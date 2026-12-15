import { describe, it, expect } from 'vitest';
import { descriptionToHtml, withDescriptionHtml, DESCRIPTION_HTML_KEY } from './openapi-markdown.js';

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
