/**
 * Builds a same-origin path from a `#doc=...` location hash, or returns
 * undefined when the hash has no value or the path would leave the origin
 * (e.g. `#doc=/evil.test` or `#doc=\evil.test` become scheme-relative URLs).
 */
export function getHashBackPath(hash: string): string | undefined {
  if (!hash.includes('#doc')) return undefined;

  const parts = hash.split('=');
  const path = '/' + parts[1] + (parts[2] !== undefined ? '=' + parts[2] : '');

  try {
    const base = window.location.origin;
    return new URL(path, base).origin === base ? path : undefined;
  } catch {
    return undefined;
  }
}
