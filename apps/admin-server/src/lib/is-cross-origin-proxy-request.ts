export function isCrossOriginProxyRequest(
  headers: Headers,
  ownOrigin: string
): boolean {
  const fetchSite = headers.get('sec-fetch-site');
  if (fetchSite) return fetchSite !== 'same-origin' && fetchSite !== 'none';

  const origin = headers.get('origin');
  if (origin) return origin !== ownOrigin;

  return false;
}
