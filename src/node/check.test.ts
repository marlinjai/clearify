import { describe, expect, it } from 'vitest';
import { codeLines, overviewBodyProblems } from './check.js';

describe('codeLines', () => {
  it('follows CommonMark fences', () => {
    const lines = ['a', '````md', '```', 'x', '```', '````', 'b', '```js', '```js', 'y', '```', 'c', '~~~', '```', '~~~', 'd', '```not`a fence', 'e'];
    const code = codeLines(lines);
    expect(lines.filter((_, i) => !code[i])).toEqual(['a', 'b', 'c', 'd', '```not`a fence', 'e']);
  });
});

describe('overviewBodyProblems', () => {
  it('accepts a body that starts with a ## section, after imports, comments and definitions', () => {
    expect(overviewBodyProblems('import {\n  A,\n  B,\n} from "./x";\nexport const meta = {\n  a: 1,\n};\n\n{/* a note */}\n\n## Start\n\nText.\n\n### Deep\n', true)).toEqual([]);
    expect(overviewBodyProblems('<!-- note -->\n\n[a]: ./x.md\n\n## Start\n\n```md\n# not a heading\n## Features\n```\n', false)).toEqual([]);
    expect(overviewBodyProblems('', false)).toEqual([]);
  });
  it('flags text before the first section, and a first section below ##', () => {
    expect(overviewBodyProblems('Intro here.\n\n## Start\n', false)).toEqual([
      '"Intro here.": an overview page\'s body starts with a ## section; put it under one, or into summary',
    ]);
    expect(overviewBodyProblems('### Deep\n', false)[0]).toContain('"### Deep": an overview page\'s body starts with a ## section');
  });
  it('flags a title, setext headings included', () => {
    expect(overviewBodyProblems('Title\n=====\n\n## Start\n', false)).toEqual([
      '"# Title": an overview page\'s title comes from its frontmatter; start the body at ##',
    ]);
  });
  it('flags any heading whose id would be the template\'s own', () => {
    expect(overviewBodyProblems('## Start\n\n### Features\n\n## Get access?\n\nFeatures!\n--------\n', false)).toEqual([
      '"### Features" would share an id with the overview\'s own section; name it differently',
      '"## Get access?" would share an id with the overview\'s own section; name it differently',
      '"## Features!" would share an id with the overview\'s own section; name it differently',
    ]);
  });
});
