// caps: network
// Bolts (model): fetches the user's Apple calendar feed (.ics) and keeps the last good copy. The network call
// (`request`) and the file adapter are passed in; the clock too. Never more than one fetch per 5 minutes, a failed
// fetch included (no retry loops). Offline or failing, the last good copy comes back with its time. The link is a
// secret: it is only given to `request`, never saved, and no result or message ever holds it (a thrown error is
// dropped, because its text can hold the address).
// createCalendarFeed({ request, adapter, folder, now }) -> { refresh(link), readCopy(), clear() }
//   request(url, { method }) -> { status, text }; adapter: { exists, read, write, remove }; folder: the plugin folder.
//   refresh(link) -> { status: 'fetched'|'throttled'|'failed'|'refused'|'no-link', text, copiedAt, message }
// Test: dev/loom/bolts/test/calendar-feed/calendar-feed.test.js

const { checkCalendarLink, NO_LINK_MESSAGE } = require('./feed-link.ts');

const FIVE_MINUTES_MS = 300000;
const HTTP_OK_FIRST = 200;
const HTTP_OK_LAST = 299;
const CACHE_NAME = 'calendar-cache.ics';
const STAMP_NAME = 'calendar-cache-time.txt';
const CALENDAR_START = 'BEGIN:VCALENDAR';
const UNREACHED_MESSAGE = 'The calendar could not be reached.';

interface FeedAdapter {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  write(path: string, text: string): Promise<void>;
  remove(path: string): Promise<void>;
}

interface FeedParts {
  request: (url: string, options: { method: string }) => Promise<{ status: number; text: string }>;
  adapter: FeedAdapter;
  folder: string | (() => string);
  slot?: string;
  now: () => number;
}

interface FeedCopy {
  text: string;
  copiedAt: number;
}

interface FeedResult {
  status: 'fetched' | 'throttled' | 'failed' | 'refused' | 'no-link';
  text: string | null;
  copiedAt: number | null;
  message: string;
}

function isCalendarReply(reply: { status: number; text: string } | null): reply is { status: number; text: string } {
  if (!reply || typeof reply.text !== 'string') return false;
  const isGoodStatus = reply.status >= HTTP_OK_FIRST && reply.status <= HTTP_OK_LAST;
  return isGoodStatus && reply.text.trimStart().startsWith(CALENDAR_START);
}

function createCalendarFeed(parts: FeedParts) {
  const { request, adapter, now } = parts;
  // one calendar's files carry its slot before the extension ('' for the first, '-2' gives calendar-cache-2.ics)
  const slot = parts.slot || '';
  const getPathOf = (name: string) => {
    const folder = typeof parts.folder === 'function' ? parts.folder() : parts.folder;
    return `${folder}/${name.replace(/(\.[a-z]+)$/, `${slot}$1`)}`;
  };
  let lastAttemptAt: number | null = null;

  async function readCopy(): Promise<FeedCopy | null> {
    const [cachePath, stampPath] = [getPathOf(CACHE_NAME), getPathOf(STAMP_NAME)];
    if (!(await adapter.exists(cachePath))) return null;
    const text = await adapter.read(cachePath);
    const stamp = (await adapter.exists(stampPath)) ? Number(await adapter.read(stampPath)) : NaN;
    return { text, copiedAt: Number.isFinite(stamp) ? stamp : now() };
  }

  async function saveCopy(text: string, copiedAt: number): Promise<void> {
    await adapter.write(getPathOf(CACHE_NAME), text);
    await adapter.write(getPathOf(STAMP_NAME), String(copiedAt));
  }

  async function makeAnswer(status: FeedResult['status'], message: string): Promise<FeedResult> {
    const copy = await readCopy();
    return { status, text: copy ? copy.text : null, copiedAt: copy ? copy.copiedAt : null, message };
  }

  async function tryRequest(url: string) {
    try {
      return await request(url, { method: 'GET' });
    } catch (error) {
      return null; // dropped on purpose: the text of a network error can hold the address
    }
  }

  async function refresh(link: unknown): Promise<FeedResult> {
    const verdict = checkCalendarLink(link);
    if (!verdict.isOk) {
      // no request and no file touched: there is nothing to show for a link that is missing or refused
      const status = verdict.message === NO_LINK_MESSAGE ? 'no-link' : 'refused';
      return { status, text: null, copiedAt: null, message: verdict.message || NO_LINK_MESSAGE };
    }
    const startedAt = now();
    if (lastAttemptAt !== null && startedAt - lastAttemptAt < FIVE_MINUTES_MS) return makeAnswer('throttled', '');
    lastAttemptAt = startedAt;
    const reply = await tryRequest(verdict.url as string);
    if (!isCalendarReply(reply)) return makeAnswer('failed', UNREACHED_MESSAGE);
    await saveCopy(reply.text, startedAt);
    return { status: 'fetched', text: reply.text, copiedAt: startedAt, message: '' };
  }

  async function clear(): Promise<void> {
    for (const name of [CACHE_NAME, STAMP_NAME]) {
      const path = getPathOf(name);
      if (await adapter.exists(path)) await adapter.remove(path);
    }
    lastAttemptAt = null;
  }

  return { refresh, readCopy, clear };
}

if (typeof module !== 'undefined') module.exports = { createCalendarFeed };
