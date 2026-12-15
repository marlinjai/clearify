import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { loadApiSpec } from './config.js';
import { inlineRefsKeepingCycles, RECURSIVE_KEY } from './openapi-cycles.js';
import { SchemaViewer } from '../theme/components/openapi/SchemaViewer.js';

// An invented spec with two recursive schemas, the shapes that broke the build:
// a filter tree whose children are filters, and steps that contain steps.
const SPEC = {
  openapi: '3.1.0',
  info: { title: 'Example Shop', version: '1' },
  paths: {
    '/segments': {
      post: {
        requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Filter' } } } },
        responses: { '200': { description: 'ok', content: { 'application/json': { schema: { $ref: '#/components/schemas/Step' } } } } },
      },
    },
  },
  components: {
    schemas: {
      Filter: {
        type: 'object',
        properties: {
          field: { type: 'string' },
          children: { type: 'array', items: { $ref: '#/components/schemas/Filter' } },
        },
      },
      Step: {
        type: 'object',
        properties: { then: { $ref: '#/components/schemas/Branch' } },
      },
      Branch: {
        type: 'object',
        properties: { steps: { type: 'array', items: { $ref: '#/components/schemas/Step' } } },
      },
    },
  },
};

describe('recursive OpenAPI schemas', () => {
  it('loads a spec whose schemas reach themselves, and it serialises', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'clearify-recursive-'));
    try {
      writeFileSync(join(dir, 'openapi.json'), JSON.stringify(SPEC));
      const spec = await loadApiSpec({ specPath: join(dir, 'openapi.json'), owner: 'the site' });
      const text = JSON.stringify(spec);
      const body = spec.paths['/segments'].post.requestBody.content['application/json'].schema;
      expect(body.properties.children.items).toEqual({ [RECURSIVE_KEY]: 'Filter', $ref: '#/components/schemas/Filter', title: 'Filter', type: 'object' });
      const step = spec.paths['/segments'].post.responses['200'].content['application/json'].schema;
      expect(step.properties.then.properties.steps.items[RECURSIVE_KEY]).toBe('Step');
      expect(text.length).toBeGreaterThan(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('inlines shared, non-recursive schemas in full and keeps sibling keywords', () => {
    const doc = {
      components: { schemas: { Id: { type: 'string' } } },
      a: { $ref: '#/components/schemas/Id', description: 'The order id' },
      b: { inner: { $ref: '#/components/schemas/Id' } },
    };
    const out = inlineRefsKeepingCycles(doc) as any;
    expect(out.a).toEqual({ type: 'string', description: 'The order id' });
    expect(out.b.inner).toEqual({ type: 'string' });
  });

  it('marks a schema that refers to itself directly', () => {
    const doc = { components: { schemas: { Node: { type: 'object', properties: { next: { $ref: '#/components/schemas/Node' } } } } } };
    const out = inlineRefsKeepingCycles(doc) as any;
    expect(out.components.schemas.Node.properties.next).toEqual({ [RECURSIVE_KEY]: 'Node', $ref: '#/components/schemas/Node', title: 'Node', type: 'object' });
  });

  it('shows the repeat as a reference in the schema viewer', async () => {
    const filter = { ...SPEC.components.schemas.Filter, properties: { ...SPEC.components.schemas.Filter.properties, children: { type: 'array', items: { [RECURSIVE_KEY]: 'Filter', type: 'object' } } } };
    const html = renderToString(React.createElement(SchemaViewer, { schema: filter, defaultExpanded: true }));
    expect(html).toContain('Recursive: the same Filter as above.');
  });
});

describe('recursive groups and edge cases', () => {
  it('stays small for a group of schemas that all refer to each other', () => {
    const n = 12;
    const schemas: Record<string, unknown> = {};
    for (let i = 0; i < n; i++) {
      const properties: Record<string, unknown> = {};
      for (let j = 0; j < n; j++) if (j !== i) properties[`to${j}`] = { $ref: `#/components/schemas/S${j}` };
      schemas[`S${i}`] = { type: 'object', properties };
    }
    const doc = {
      paths: { '/x': { post: { requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/S0' } } } } } } },
      components: { schemas },
    };
    const text = JSON.stringify(inlineRefsKeepingCycles(doc));
    // Each operation and component expands each schema of the group at most once.
    expect(text.length).toBeLessThan(200_000);
  });

  it('expands non-recursive shared schemas in full everywhere', () => {
    const doc = {
      components: { schemas: { Money: { type: 'object', properties: { amount: { type: 'number' } } } } },
      paths: { '/x': { get: { a: { $ref: '#/components/schemas/Money' }, b: { $ref: '#/components/schemas/Money' } } } },
    };
    const op = (inlineRefsKeepingCycles(doc) as any).paths['/x'].get;
    expect(op.a).toEqual(op.b);
    expect(op.b.properties.amount.type).toBe('number');
  });

  it('lets annotations override and other siblings only fill gaps', () => {
    const doc = {
      components: { schemas: { Item: { type: 'object', description: 'An item', properties: { id: { type: 'string' } } } } },
      x: { $ref: '#/components/schemas/Item', description: 'The first item', properties: { other: { type: 'number' } }, maxProperties: 3 },
    };
    const x = (inlineRefsKeepingCycles(doc) as any).x;
    expect(x.description).toBe('The first item');
    expect(Object.keys(x.properties)).toEqual(['id']);
    expect(x.maxProperties).toBe(3);
  });

  it('matches escaped and percent-encoded names, and survives a malformed escape', () => {
    const doc = {
      components: { schemas: { 'Foo Bar': { type: 'object', properties: { self: { $ref: '#/components/schemas/Foo%20Bar' } } }, 'a/b': { type: 'string' } } },
      p: { $ref: '#/components/schemas/a~1b' },
      q: { $ref: '#/components/schemas/100%' },
    };
    const out = inlineRefsKeepingCycles(doc) as any;
    expect(out.components.schemas['Foo Bar'].properties.self[RECURSIVE_KEY]).toBe('Foo Bar');
    expect(out.p).toEqual({ type: 'string' });
    expect(out.q).toEqual({ $ref: '#/components/schemas/100%' });
  });

  it('keeps a description beside a recursive reference in the viewer', () => {
    const filter = { type: 'object', properties: { children: { type: 'array', items: { [RECURSIVE_KEY]: 'Filter', description: 'Child filters' } } } };
    const html = renderToString(React.createElement(SchemaViewer, { schema: filter, defaultExpanded: true }));
    expect(html).toContain('Child filters Recursive: the same Filter as above.');
  });

  it('renders the Markdown of a description beside a recursive reference, then the note', async () => {
    const { withDescriptionHtml } = await import('./openapi-markdown.js');
    const filter = withDescriptionHtml({ type: 'object', properties: { children: { type: 'array', items: { [RECURSIVE_KEY]: 'Filter', description: 'Child `filters`' } } } });
    const html = renderToString(React.createElement(SchemaViewer, { schema: filter, defaultExpanded: true }));
    expect(html).toContain('<code>filters</code>');
    expect(html).toContain('Recursive: the same Filter as above.');
  });
});

describe('code examples', () => {
  it('stop at a recursive reference', async () => {
    const { generateSnippets } = await import('../theme/components/openapi/generate-snippets.js');
    const snippets = generateSnippets({
      method: 'post',
      path: '/segments',
      baseUrl: 'https://api.example.org',
      requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { children: { type: 'array', items: { [RECURSIVE_KEY]: 'Filter', type: 'object' } } } } } } },
    } as any);
    expect(snippets[0].code).toContain('"children": [');
    expect(snippets[0].code).toContain('{}');
  });
});
