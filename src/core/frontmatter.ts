import matter from 'gray-matter';

/** The reason a page's frontmatter is not valid YAML, with its line in the file. */
export function frontmatterProblem(error: unknown): string {
  const e = error as { reason?: string; mark?: { line?: number }; message?: string };
  const line = typeof e.mark?.line === 'number' ? ` (line ${e.mark.line + 1})` : '';
  const reason = e.reason ?? e.message ?? String(error);
  return `the frontmatter is not valid YAML${line}: ${reason}. Quote a value that contains ": " or starts with a character YAML reads as syntax.`;
}

/**
 * Parses a page's frontmatter. A page whose frontmatter is not valid YAML
 * fails with its file and line, instead of a parser stack trace.
 */
export function readMatter(content: string, filePath: string): matter.GrayMatterFile<string> {
  try {
    return matter(content);
  } catch (error) {
    // gray-matter caches a text before it parses it, so a failed parse leaves
    // an entry behind that the next read of the same text returns as valid,
    // with no data. Drop it, so every read of this page fails the same way.
    delete (matter as unknown as { cache: Record<string, unknown> }).cache[content];
    throw new Error(`${filePath}: ${frontmatterProblem(error)}`);
  }
}
