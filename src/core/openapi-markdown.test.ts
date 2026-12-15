import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { descriptionToHtml, withDescriptionHtml, DESCRIPTION_HTML_KEY, DESCRIPTION_TEXT_HTML_KEY } from './openapi-markdown.js';
import { Description, withoutDescriptionHtml } from '../theme/components/openapi/Description.js';
import { SchemaViewer } from '../theme/components/openapi/SchemaViewer.js';

describe('descriptionToHtml', () => {
  it('renders code, links and lists', () => {
    const html = descriptionToHtml('Use `limit` to page. See [the guide](./guide).\n\n- one\n- two');
    expect(html).toContain('<code>limit</code>');
    expect(html).toContain('<a href="./guide">the guide</a>');
    expect(html).toContain('<ul>');
    expect(html).toContain('<li>one</li>');
  });

  it('renders GitHub tables', () => {
    expect(descriptionToHtml('| a | b |\n|---|---|\n| 1 | 2 |')).toContain('<table>');
  });

  it('drops raw HTML instead of passing it through', () => {
    const html = descriptionToHtml('Hello <script>alert(1)</script> <img src=x onerror=alert(1)>\n\n<div onclick="x()">block</div>');
    expect(html).not.toMatch(/<script|onerror|onclick|<img|<div/i);
    expect(html).toContain('Hello');
  });

  it('removes unsafe link targets and marks external links', () => {
    expect(descriptionToHtml('[x](javascript:alert(1))')).toBe('<p><a>x</a></p>');
    expect(descriptionToHtml('[x](data:text/html,hi)')).toBe('<p><a>x</a></p>');
    expect(descriptionToHtml('[x](https://example.org)')).toBe('<p><a href="https://example.org" rel="noopener noreferrer">x</a></p>');
    expect(descriptionToHtml('[x](mailto:a@example.org)')).toContain('href="mailto:a@example.org"');
    expect(descriptionToHtml('[x](#webhooks)')).toContain('href="#webhooks"');
  });

  it('escapes text that looks like markup', () => {
    expect(descriptionToHtml('a < b & c')).toBe('<p>a &#x3C; b &#x26; c</p>');
  });
});

describe('withDescriptionHtml', () => {
  it('adds HTML beside every description, deep, and leaves examples alone', () => {
    const spec = {
      info: { description: 'The **API**' },
      paths: { '/x': { get: { description: 'Get `x`', parameters: [{ name: 'q', description: 'A *query*' }],
        responses: { 200: { description: 'OK', content: { 'application/json': { example: { description: '**raw**' } } } } } } } },
    };
    const out: any = withDescriptionHtml(spec);
    expect(out.info[DESCRIPTION_HTML_KEY]).toBe('<p>The <strong>API</strong></p>');
    expect(out.paths['/x'].get[DESCRIPTION_HTML_KEY]).toContain('<code>x</code>');
    expect(out.paths['/x'].get.parameters[0][DESCRIPTION_HTML_KEY]).toContain('<em>query</em>');
    expect(out.paths['/x'].get.responses[200].content['application/json'].example).toEqual({ description: '**raw**' });
    expect((spec.info as any)[DESCRIPTION_HTML_KEY]).toBeUndefined();
  });

  it('keeps a property named description (a schema, not a string) as it is', () => {
    const out: any = withDescriptionHtml({ properties: { description: { type: 'string', description: 'The `text`' } } });
    expect(out.properties.description.type).toBe('string');
    expect(out.properties.description[DESCRIPTION_HTML_KEY]).toContain('<code>text</code>');
    expect(out[DESCRIPTION_HTML_KEY]).toBeUndefined();
  });

  it('renders a shared object once and keeps the sharing', () => {
    const shared = { description: 'shared' };
    const out: any = withDescriptionHtml({ a: shared, b: shared });
    expect(out.a).toBe(out.b);
  });
});

describe('markup injection', () => {
  const titlePayload = '[x](/a "t><img src=x onerror=alert(1)>")';

  it('a link title cannot become markup in the no-links variant of a response', () => {
    const out: any = withDescriptionHtml({ responses: { 200: { description: titlePayload } } });
    const textHtml = out.responses[200][DESCRIPTION_TEXT_HTML_KEY];
    expect(textHtml).toBe('<p><span>x</span></p>');
    const html = renderToString(React.createElement(Description, { of: out.responses[200], inline: true, noLinks: true }));
    expect(html).not.toMatch(/<img|onerror/);
  });

  it('a link title stays inside its attribute in the linked variant', () => {
    const html = descriptionToHtml(titlePayload);
    const div = renderToString(React.createElement(Description, { of: { description: titlePayload, [DESCRIPTION_HTML_KEY]: html } }));
    // The only element is the link; the payload is attribute text.
    // Quoted attribute values are text in HTML; outside them only the link is markup.
    expect(div.replace(/"[^"]*"/g, '""').match(/<[a-z]+/g)).toEqual(['<div', '<p', '<a']);
  });

  it('ignores HTML keys a spec author wrote, with or without a description', () => {
    const out: any = withDescriptionHtml({
      a: { description: '  ', [DESCRIPTION_HTML_KEY]: '<img src=x onerror=1>' },
      b: { [DESCRIPTION_TEXT_HTML_KEY]: '<img src=x onerror=1>' },
      c: { description: 'ok', [DESCRIPTION_HTML_KEY]: '<img src=x onerror=1>' },
    });
    expect(out.a[DESCRIPTION_HTML_KEY]).toBeUndefined();
    expect(out.b[DESCRIPTION_TEXT_HTML_KEY]).toBeUndefined();
    expect(out.c[DESCRIPTION_HTML_KEY]).toBe('<p>ok</p>');
  });

  it('a recursive reference with a blank description shows only the note', () => {
    const schema = withDescriptionHtml({ 'x-clearify-recursive': 'Filter', description: '  ', [DESCRIPTION_HTML_KEY]: '<img src=x onerror=1>' });
    const html = renderToString(React.createElement(SchemaViewer, { schema }));
    expect(html).not.toMatch(/<img|onerror/);
    expect(html).toContain('Recursive: the same Filter as above.');
  });

  it('a property named like a data key is a schema: rendered, and author HTML keys dropped', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const out: any = withDescriptionHtml({ type: 'object', properties: {
      example: { type: 'string', description: 'The `example`', [DESCRIPTION_HTML_KEY]: evil },
      default: { type: 'string', description: 'x', [DESCRIPTION_HTML_KEY]: evil },
    }, components: { schemas: { enum: { description: 'e', [DESCRIPTION_HTML_KEY]: evil } } } });
    expect(out.properties.example[DESCRIPTION_HTML_KEY]).toContain('<code>example</code>');
    expect(out.properties.default[DESCRIPTION_HTML_KEY]).toBe('<p>x</p>');
    expect(out.components.schemas.enum[DESCRIPTION_HTML_KEY]).toBe('<p>e</p>');
    const html = renderToString(React.createElement(SchemaViewer, { schema: out, defaultExpanded: true }));
    expect(html).not.toMatch(/<img|onerror/);
  });

  it('strips author HTML keys inside example data while keeping the data as written', () => {
    const out: any = withDescriptionHtml({ example: { description: '**raw**', [DESCRIPTION_HTML_KEY]: '<img>' }, enum: [{ [DESCRIPTION_TEXT_HTML_KEY]: 'x', v: 1 }] });
    expect(out.example).toEqual({ description: '**raw**' });
    expect(out.enum).toEqual([{ v: 1 }]);
  });

  it('a spec passed by hand loses its HTML keys', () => {
    const out: any = withoutDescriptionHtml({ info: { description: 'd', [DESCRIPTION_HTML_KEY]: '<img src=x onerror=1>' }, list: [{ [DESCRIPTION_TEXT_HTML_KEY]: 'x' }] });
    expect(out.info).toEqual({ description: 'd' });
    expect(out.list[0]).toEqual({});
  });

  it('removes protocol-relative link and image targets', () => {
    expect(descriptionToHtml('[x](//tracker.example.org/a)')).toBe('<p><a>x</a></p>');
    expect(descriptionToHtml('![p](//tracker.example.org/p.png)')).not.toContain('src=');
    expect(descriptionToHtml('[x](../guide)')).toContain('href="../guide"');
    expect(descriptionToHtml('[x](guide)')).toContain('href="guide"');
  });

  it('adds the no-links variant only to response descriptions', () => {
    const out: any = withDescriptionHtml({ description: 'top', responses: { 404: { description: 'See [docs](/d)' } } });
    expect(out[DESCRIPTION_TEXT_HTML_KEY]).toBeUndefined();
    expect(out.responses[404][DESCRIPTION_TEXT_HTML_KEY]).toBe('<p>See <span>docs</span></p>');
  });
  it('a property named responses is a schema: rendered, and author HTML keys dropped', () => {
    const out: any = withDescriptionHtml({ type: 'object', properties: {
      responses: { type: 'string', description: 'The `responses`', [DESCRIPTION_HTML_KEY]: '<img src=x onerror=alert(1)>' },
    } });
    expect(out.properties.responses[DESCRIPTION_HTML_KEY]).toBe('<p>The <code>responses</code></p>');
  });

  it('a schema named like a name map keeps its example as data', () => {
    const out: any = withDescriptionHtml({ type: 'object', properties: {
      properties: { type: 'object', example: { description: '**raw**' } },
    } });
    expect(out.properties.properties.example).toEqual({ description: '**raw**' });
  });
});
