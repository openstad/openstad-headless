export function sanitizeUrl(url: string | undefined | null): string {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';

  if (/^\/\//.test(trimmed)) return '';
  if (/^(\/|\.\/|\.\.\/|#|\?)/.test(trimmed)) return trimmed;

  const stripped = trimmed.replace(/[^\x21-\x7e]/g, '');

  if (/^(https?:|mailto:|tel:)/i.test(stripped)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(stripped)) return '';

  return trimmed;
}

/**
 * Navigate to a config-supplied URL, but only when it passes sanitizeUrl
 * (no javascript:/data: schemes). Unsafe or empty URLs are ignored.
 */
export function redirectTo(url: string | undefined | null): void {
  const safe = sanitizeUrl(url);
  if (safe) document.location.href = safe;
}
