import type { SearchRecord } from '../core/search.js';

/** A loaded shard: its records and their flexsearch index. */
export interface LoadedShard {
  key: string;
  records: SearchRecord[];
  index: { search: (query: string, options: Record<string, unknown>) => { field: string; result: number[] }[] };
}

export interface SearchHit {
  shard: string;
  record: SearchRecord;
}

type FlexSearchModule = { Document: new (options: Record<string, unknown>) => any };

/**
 * Index a shard's records. Words match from their start ("refu" finds
 * "refund"), in the heading, the page title and the text.
 */
export function indexShard(flexsearch: FlexSearchModule, key: string, records: SearchRecord[]): LoadedShard {
  const index = new flexsearch.Document({
    tokenize: 'forward',
    document: { id: 'id', index: ['heading', 'page', 'text'] },
  });
  for (const record of records) index.add(record);
  return { key, records, index };
}

/** A match in a heading counts most, then in the page title, then in the text. */
const FIELD_WEIGHT: Record<string, number> = { heading: 4, page: 2, text: 1 };
const PER_FIELD = 30;

/** The best hits across shards, best first. */
export function searchShards(shards: LoadedShard[], query: string, limit = 12): SearchHit[] {
  const q = query.trim();
  if (!q) return [];
  const scored: { hit: SearchHit; tier: number; score: number }[] = [];
  for (const shard of shards) {
    // A long section is several records with one address, so a field's first
    // PER_FIELD records may hold fewer distinct addresses than the limit:
    // ask for more until enough distinct ones are found or the index is spent.
    let depth = PER_FIELD;
    let found: { field: string; result: number[] }[] = [];
    for (;;) {
      found = shard.index.search(q, { limit: depth, suggest: true });
      const addresses = new Set<string>();
      for (const { result } of found) for (const id of result) if (shard.records[id]) addresses.add(shard.records[id].path);
      const spent = found.every(({ result }) => result.length < depth);
      if (addresses.size >= limit || spent || depth >= shard.records.length) break;
      depth *= 2;
    }
    const scores = new Map<number, number>();
    const tiers = new Map<number, number>();
    for (const { field, result } of found) {
      result.forEach((id, rank) => {
        // Earlier ranks score a little more, so the index's own order breaks ties.
        const s = (FIELD_WEIGHT[field] ?? 1) * (1 - rank / (depth * 2));
        scores.set(id, (scores.get(id) ?? 0) + s);
        tiers.set(id, Math.max(tiers.get(id) ?? 0, FIELD_WEIGHT[field] ?? 1));
      });
    }
    for (const [id, score] of scores) {
      const record = shard.records[id];
      if (record) scored.push({ hit: { shard: shard.key, record }, tier: tiers.get(id) ?? 1, score: score + (record.kind === 'page' ? 0.5 : 0) });
    }
  }
  // A long section is several records with one address: show it once, at its best.
  const seen = new Set<string>();
  return scored
    // The strongest matching field decides first; rank and the page bonus only order hits within it.
    .sort((a, b) => b.tier - a.tier || b.score - a.score || a.hit.record.path.localeCompare(b.hit.record.path))
    .filter((s) => {
      const key = `${s.hit.shard} ${s.hit.record.path}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit)
    .map((s) => s.hit);
}

/** Text around the first word of the query found in it, or the text's start. */
export function excerpt(text: string, query: string, length = 140): string {
  const lower = text.toLowerCase();
  let at = -1;
  for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    at = lower.indexOf(word);
    if (at !== -1) break;
  }
  if (at === -1 || at < 40) return text.length > length ? `${text.slice(0, length).trimEnd()}...` : text;
  const start = text.lastIndexOf(' ', at - 30) + 1;
  const piece = text.slice(start, start + length);
  return `...${piece.trimEnd()}${start + length < text.length ? '...' : ''}`;
}
