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
