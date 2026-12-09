// caps: none
// A link address without its tracking tail: utm_* (and fbclid, gclid) parameters, a leading www., a trailing /.
// The same link shared twice then matches, whatever app it came from. Not an address: handed back as it was.
// getTidyUrl(url) -> the tidy address
// Tested in Node (test/inbox-record/clean-link-url.test.js).
const TRACKING_PARAMETER = /^(?:utm_.*|fbclid|gclid)$/i;
const WWW_PREFIX = /^www\./i;
const TRAILING_SLASHES = /\/+$/;

function getTidyUrl(url: string): string {
  const text = String(url || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch (error) {
    return text;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return text;
  for (const key of [...parsed.searchParams.keys()]) if (TRACKING_PARAMETER.test(key)) parsed.searchParams.delete(key);
  parsed.hostname = parsed.hostname.replace(WWW_PREFIX, '');
  const path = parsed.pathname.replace(TRAILING_SLASHES, '');
  const query = parsed.searchParams.toString();
  return `${parsed.protocol}//${parsed.host}${path}${query ? `?${query}` : ''}${parsed.hash}`;
}

if (typeof module !== 'undefined') module.exports = { getTidyUrl };
