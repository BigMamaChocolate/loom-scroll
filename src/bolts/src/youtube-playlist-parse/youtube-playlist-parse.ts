// caps: none
// Bolts (pure): reads a YouTube playlist feed (Atom text) into the same records the Liked list reader makes
// ({ id, title, channel, likedAt, kind, seconds }). The feed has no like date, category or length, so those stay as a
// like leaves them when YouTube gives none: likedAt '', kind '', seconds null. A plain reader, not DOMParser, so it
// runs the same in Node tests and on a phone. A video listed twice gives one record (the first).
// parsePlaylistFeed(text) -> records, or null when the text is not an Atom feed
// Tested in Node (test/youtube-playlist-parse/youtube-playlist-parse.test.js).
const { getLikeKind } = require('../youtube-short-rule/youtube-short-rule.ts');

const ATOM_FEED = /<feed[\s>][^>]*xmlns="http:\/\/www\.w3\.org\/2005\/Atom"/;
const ENTRY = /<entry>([\s\S]*?)<\/entry>/g;
const VIDEO_ID = /<yt:videoId>([^<]*)<\/yt:videoId>/;
const TITLE = /<title>([^<]*)<\/title>/;
const CHANNEL = /<author>\s*<name>([^<]*)<\/name>/;
const CODE = /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g;
const NAMED_CODES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const HEX_RADIX = 16;
const HEX_MARK_LENGTH = 2; // the "#x" before a hex code
const LAST_CODE_POINT = 0x10ffff;

function decodeCode(whole: string, code: string): string {
  if (code[0] !== '#') return NAMED_CODES[code];
  const point = code[1] === 'x' ? parseInt(code.slice(HEX_MARK_LENGTH), HEX_RADIX) : parseInt(code.slice(1), 10);
  // a number that is no character (a hex code with no digits, or past the last character) stays as the text it was
  return Number.isInteger(point) && point <= LAST_CODE_POINT ? String.fromCodePoint(point) : whole;
}

/** The text of the first match, with its codes read, or '' when there is none. */
function getText(entry: string, pattern: RegExp): string {
  const found = pattern.exec(entry);
  return found ? found[1].replace(CODE, decodeCode).trim() : '';
}

function parsePlaylistFeed(text: unknown): any[] | null {
  if (typeof text !== 'string' || !ATOM_FEED.test(text)) return null;
  const records: any[] = [];
  const seen = new Set<string>();
  for (const found of text.matchAll(ENTRY)) {
    const videoId = getText(found[1], VIDEO_ID);
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);
    records.push({
      id: videoId,
      title: getText(found[1], TITLE),
      channel: getText(found[1], CHANNEL),
      likedAt: '',
      kind: getLikeKind(''),
      seconds: null
    });
  }
  return records;
}

if (typeof module !== 'undefined') module.exports = { parsePlaylistFeed };
