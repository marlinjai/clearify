import { describe, expect, it } from 'vitest';
import React from 'react';
import { tableLabel } from './table-label.js';

const h = React.createElement;

describe('tableLabel', () => {
  it('names a table after its header cells, inline markup included', () => {
    const head = h('thead', null, h('tr', null, h('th', null, 'Option'), h('th', null, h('code', null, 'type'), ' info')));
    const body = h('tbody', null, h('tr', null, h('td', null, 'a'), h('td', null, 'b')));
    expect(tableLabel([head, body])).toBe('Table: Option, type info');
  });
  it('falls back to "Table" without header cells', () => {
    expect(tableLabel(h('tbody', null, h('tr', null, h('td', null, 'a'))))).toBe('Table');
    expect(tableLabel(null)).toBe('Table');
  });
  it('keeps a long label short', () => {
    const cells = Array.from({ length: 30 }, (_, i) => h('th', { key: i }, `Column ${i}`));
    const label = tableLabel(h('thead', null, h('tr', null, cells)));
    expect(label.length).toBe(120);
    expect(label.endsWith('...')).toBe(true);
  });
});
