import { describe, expect, it } from 'vitest';
import FlexSearch from 'flexsearch';
import { excerpt, indexShard, searchShards } from './search-engine.js';
import type { SearchRecord } from '../core/search.js';

const shop: SearchRecord[] = [
  { id: 0, kind: 'page', path: '/shop', page: 'Example Shop', heading: '', text: 'Orders and carts for an online shop.' },
  { id: 1, kind: 'section', path: '/shop/orders#refunds', page: 'Orders', heading: 'Refunds', text: 'Give money back for an order.' },
  { id: 2, kind: 'operation', path: '/shop/api#tag/Orders/post/refunds', page: 'Shop API', heading: 'POST /refunds', text: 'Create a refund createRefund Orders' },
];
const ledger: SearchRecord[] = [
  { id: 0, kind: 'section', path: '/ledger/close#closing', page: 'Close a period', heading: 'Closing', text: 'Refunds booked in a closed period move to the next one.' },
];

describe('searchShards', () => {
  const shards = [indexShard(FlexSearch as any, 'shop', shop), indexShard(FlexSearch as any, 'ledger', ledger)];

  it('ranks a heading match above a text match, across shards', () => {
    const hits = searchShards(shards, 'refund');
    const paths = hits.map((h) => h.record.path);
    // Both heading matches first (the operation's text matches as well), the
    // text-only match of the other product last.
    expect(paths.slice(0, 2).sort()).toEqual(['/shop/api#tag/Orders/post/refunds', '/shop/orders#refunds']);
    expect(paths[2]).toBe('/ledger/close#closing');
    expect(hits[2].shard).toBe('ledger');
  });

  it('matches the start of a word, and searches only the shards it is given', () => {
    expect(searchShards([shards[0]], 'cart').map((h) => h.record.path)).toEqual(['/shop']);
    expect(searchShards([shards[1]], 'cart')).toEqual([]);
  });

  it('finds a second section behind a long first one split into many records', () => {
    const many: SearchRecord[] = Array.from({ length: 40 }, (_, id) => ({ id, kind: 'section' as const, path: '/c#long', page: 'Config', heading: 'Theme', text: 'theme words' }));
    many.push({ id: 40, kind: 'section', path: '/c#other', page: 'Config', heading: 'Other', text: 'theme elsewhere' });
    const hits = searchShards([indexShard(FlexSearch as any, '', many)], 'theme');
    expect(hits.map((h) => h.record.path).sort()).toEqual(['/c#long', '/c#other']);
  });

  it('shows a section split into several records once', () => {
    const split: SearchRecord[] = [
      { id: 0, kind: 'section', path: '/c#options', page: 'Config', heading: 'Options', text: 'theme colour' },
      { id: 1, kind: 'section', path: '/c#options', page: 'Config', heading: 'Options', text: 'theme mode' },
    ];
    const hits = searchShards([indexShard(FlexSearch as any, '', split)], 'theme');
    expect(hits.map((h) => h.record.path)).toEqual(['/c#options']);
  });

  it('keeps heading matches above a page whose title and text match', () => {
    const records: SearchRecord[] = [
      { id: 0, kind: 'page', path: '/refund', page: 'Refund', heading: '', text: 'Refund policy' },
      ...Array.from({ length: 12 }, (_, i): SearchRecord => ({ id: i + 1, kind: 'section', path: `/p${i}#refund`, page: `Page ${i}`, heading: 'Refund', text: 'Details.' })),
    ];
    const hits = searchShards([indexShard(FlexSearch as any, '', records)], 'refund');
    expect(hits).toHaveLength(12);
    expect(hits.every((h) => h.record.kind === 'section')).toBe(true);
  });

  it('returns nothing for an empty query', () => {
    expect(searchShards(shards, '   ')).toEqual([]);
  });
});

describe('excerpt', () => {
  it('shows the text around the first word found, or the start', () => {
    const text = 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen refund here and more words after it';
    const around = excerpt(text, 'refund', 40);
    expect(around.startsWith('...') && around.endsWith('...')).toBe(true);
    expect(around).toContain('fourteen refund');
    expect(around).not.toContain('One two');
    expect(excerpt('Short text.', 'missing')).toBe('Short text.');
    expect(excerpt('a'.repeat(200), 'x', 10)).toBe('aaaaaaaaaa...');
  });
});
