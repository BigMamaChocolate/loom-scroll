// caps: none
// Bolts (model): checks the calendar link the user typed. Only an Apple (iCloud) calendar host is accepted, so the one
// network call of the calendar goes to Apple and nowhere else. webcal:// is rewritten to https://. The messages never
// hold the link itself: the link is a secret.
// checkCalendarLink(link) -> { isOk: true, url } | { isOk: false, message }
// Test: dev/loom/bolts/test/calendar-feed/feed-link.test.js

const NO_LINK_MESSAGE = 'No calendar link set';
const NOT_APPLE_MESSAGE =
  'That does not look like an Apple calendar link. Use the iCloud link that starts with webcal://.';
const APPLE_HOST_SUFFIX = '.icloud.com';
const WEBCAL_PREFIX = /^webcal:\/\//i;

interface LinkVerdict {
  isOk: boolean;
  url?: string;
  message?: string;
}

function makeRefusal(message: string): LinkVerdict {
  return { isOk: false, message };
}

function parseHttpsUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch (error) {
    return null;
  }
}

function isAppleHost(hostname: string): boolean {
  return hostname.endsWith(APPLE_HOST_SUFFIX) && hostname.length > APPLE_HOST_SUFFIX.length;
}

function checkCalendarLink(link: unknown): LinkVerdict {
  const typed = typeof link === 'string' ? link.trim() : '';
  if (!typed) return makeRefusal(NO_LINK_MESSAGE);
  const parsed = parseHttpsUrl(typed.replace(WEBCAL_PREFIX, 'https://'));
  if (!parsed || parsed.protocol !== 'https:' || !isAppleHost(parsed.hostname)) return makeRefusal(NOT_APPLE_MESSAGE);
  if (parsed.username || parsed.password) return makeRefusal(NOT_APPLE_MESSAGE);
  return { isOk: true, url: parsed.href };
}

if (typeof module !== 'undefined') module.exports = { checkCalendarLink, NO_LINK_MESSAGE };
