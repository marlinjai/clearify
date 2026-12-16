/**
 * The badge text for an OpenAPI `info.version`: "1.0.0" reads "v1.0.0", while
 * a version that does not start with a digit ("v1", "beta") is shown as
 * written, so "v1" never becomes "vv1". A date such as "2024-06-01" starts with
 * a digit and reads "v2024-06-01".
 */
export function versionLabel(version: unknown): string | undefined {
  if (version === undefined || version === null) return undefined;
  const text = String(version).trim();
  if (!text) return undefined;
  return /^\d/.test(text) ? `v${text}` : text;
}
