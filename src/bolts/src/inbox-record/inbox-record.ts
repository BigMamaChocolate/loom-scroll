// caps: none
// The one record every intake door writes: a small markdown file named <stamp>-<kind>.md in the vault inbox
// (_phone-inbox/shots) or the Shortcuts folder. Front matter: kind, taken (yyyyMMdd-HHmmss), and where the kind needs
// them kept (shot: all|some|picture), from (backlog), url (link, like); then the words. The doors: shot, voice, photo,
// clip, link, park (typed words), tucker (a Tucker phone drop), like (a YouTube like). Old names still read:
// <stamp>-<kind>.md or .txt, with a -<N> when two share a second.
// INBOX_KINDS, INBOX_DIR, INBOX_FILE (the file-name pattern)
// makeInboxRecord({ kind, taken, body, kept?, url?, from? }) -> { name, text }
// parseInboxRecord(raw) -> { status: 'ready', type, kept, taken, body, url?, note?, from? }
//   | { status: 'wait', reason } (a REASONS value) | { status: 'skip' } (a link with no usable address)
// getParsedHash(record) -> what a repeat of it would share (the choice and the words, or the address; not the time)
// Tested in Node (test/inbox-record/one-record-per-door.test.js, test/read-phone-screenshots/).
const { loomHash } = require('../hash/hash.ts');
const { getCleanUrl, getLinkSite } = require('../link-oembed/link-oembed.ts');
const { REASONS } = require('./waiting-reasons.ts');
const { INBOX_KINDS, MEDIA_KINDS } = require('../intake-types/intake-types.ts');

const INBOX_DIR = '_phone-inbox/shots';
const KIND_WORDS = INBOX_KINDS.join('|');
const INBOX_FILE = new RegExp(`^(\\d{8}-\\d{6})-(?:${KIND_WORDS})(?:-\\d+)?\\.(?:md|txt)$`);
/** A file that is an intake by its ending but has no usable stamp in front. */
const UNSTAMPED_FILE = new RegExp(`^(?:.*-)?(?:${KIND_WORDS})(?:-\\d+)?\\.(?:md|txt)$`);
const STAMP = /^\d{8}-\d{6}$/;
const KEPT_CHOICES = ['all', 'some', 'picture'];
const FALLBACK_KEPT = 'all';
const FENCE = '---';
const BACKLOG_FROM = 'backlog';

type InboxKind = 'shot' | 'voice' | 'photo' | 'clip' | 'link' | 'park' | 'tucker' | 'like';
interface ParsedRecord {
  status: 'ready';
  type: InboxKind;
  kept: 'all' | 'some' | 'picture';
  taken: string;
  body: string;
  /** a link's or a like's address */
  url?: string;
  note?: string;
  /** 'backlog' when the "Loom backlog" Shortcut saved it (an old screenshot) */
  from?: 'backlog';
}
type RecordParse = ParsedRecord | { status: 'wait'; reason: string } | { status: 'skip' };

function makeInboxRecord(record: {
  kind: string;
  taken: string;
  body: string;
  kept?: string;
  url?: string;
  from?: string;
}): { name: string; text: string } {
  const lines = [FENCE, `kind: ${record.kind}`];
  if (record.kept) lines.push(`kept: ${record.kept}`);
  if (record.from) lines.push(`from: ${record.from}`);
  if (record.url) lines.push(`url: ${record.url}`);
  lines.push(`taken: ${record.taken}`, FENCE);
  return { name: `${record.taken}-${record.kind}.md`, text: `${lines.join('\n')}\n${record.body}\n` };
}

/** The front matter lines as a key -> value map, or null when there is no closing fence (still being delivered). */
function readFrontmatter(lines: string[]): { fields: Record<string, string>; bodyStart: number } | null {
  if (lines[0].trim() !== FENCE) return null;
  const closing = lines.findIndex((line, position) => position > 0 && line.trim() === FENCE);
  if (closing === -1) return null;
  const fields: Record<string, string> = {};
  for (const line of lines.slice(1, closing)) {
    const colon = line.indexOf(':');
    if (colon > 0) fields[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
  }
  return { fields, bodyStart: closing + 1 };
}

/** A shared link: the url line (else the first link in the words) is the address; the rest is the words. */
function getLinkParse(fields: Record<string, string>, body: string): ParsedRecord | { status: 'skip' } {
  const url = getCleanUrl(fields.url || '') || getCleanUrl(body);
  if (!url || !getLinkSite(url)) return { status: 'skip' };
  const words = body.replace(url, '').trim();
  return { status: 'ready', kept: FALLBACK_KEPT, taken: fields.taken, body: words, type: 'link', url };
}

/** A screenshot: what to keep (or all, with a note saying the shortcut did not say), and whether it is old. */
function getScreenshotParse(fields: Record<string, string>, body: string): ParsedRecord {
  const keptWord = (fields.kept || '').toLowerCase();
  const shot: ParsedRecord = { status: 'ready', kept: FALLBACK_KEPT, taken: fields.taken, body, type: 'shot' };
  if ((fields.from || '').toLowerCase() === BACKLOG_FROM) shot.from = BACKLOG_FROM;
  if (KEPT_CHOICES.includes(keptWord)) return { ...shot, kept: keptWord as ParsedRecord['kept'] };
  const said = fields.kept ? `"${fields.kept}"` : 'nothing';
  return { ...shot, note: `The shortcut said ${said} for what to keep, so this was filed as ${FALLBACK_KEPT}.` };
}

/** A like needs its address; a park or Tucker drop is just words. */
function getWordsParse(fields: Record<string, string>, body: string): ParsedRecord | { status: 'skip' } {
  const kind = fields.kind as InboxKind;
  const record: ParsedRecord = { status: 'ready', kept: FALLBACK_KEPT, taken: fields.taken, body, type: kind };
  if (kind !== 'like') return record;
  const url = getCleanUrl(fields.url || '') || getCleanUrl(body);
  return url ? { ...record, url } : { status: 'skip' };
}

function parseInboxRecord(raw: string): RecordParse {
  const lines = String(raw || '')
    .replace(/\r\n/g, '\n')
    .split('\n');
  const frontmatter = readFrontmatter(lines);
  if (!frontmatter) return { status: 'wait', reason: REASONS.arriving };
  const { fields, bodyStart } = frontmatter;
  if (!INBOX_KINDS.includes(fields.kind)) return { status: 'wait', reason: REASONS.unknownKind };
  if (!fields.taken) return { status: 'wait', reason: REASONS.noStamp };
  if (!STAMP.test(fields.taken)) return { status: 'wait', reason: REASONS.badDate };
  const body = lines.slice(bodyStart).join('\n').trim();
  if (fields.kind === 'link') return getLinkParse(fields, body);
  // a photo or clip: the body is its caption (may be empty); the media is paired by stamp in the reader
  if (MEDIA_KINDS.includes(fields.kind))
    return { status: 'ready', kept: 'picture', taken: fields.taken, body, type: fields.kind as InboxKind };
  if (fields.kind === 'shot') return getScreenshotParse(fields, body);
  // dictated, parked and dropped words have no "what to keep": always the whole text
  return getWordsParse(fields, body);
}

/** Nothing but blank lines and spaces after the frontmatter, and no picture to stand for the content. */
const isBlankShot = (parsed: { kept: string; body: string }): boolean =>
  parsed.kept !== 'picture' && !parsed.body.trim();

/** What makes two shots the same: the choice and the words, not the time. */
const getShotHash = (kept: string, body: string): string => loomHash(`${kept}\n${body}`);

/** A photo or clip has no text to be blank or a repeat of: the stamp is what makes it itself. */
const getMediaHash = (type: string, taken: string, body: string): string => loomHash(`${type}\n${taken}\n${body}`);

/** A shared link is the same link: the address and the words make it itself, not the time. */
const getLinkHash = (url: string, body: string): string => loomHash(`link\n${url}\n${body}`);

/** The fingerprint of a parsed record of any kind (what a repeat of it would share). */
function getParsedHash(parsed: ParsedRecord): string {
  if (parsed.type === 'link') return getLinkHash(parsed.url || '', parsed.body);
  if (MEDIA_KINDS.includes(parsed.type)) return getMediaHash(parsed.type, parsed.taken, parsed.body);
  if (parsed.type === 'park' || parsed.type === 'tucker' || parsed.type === 'like')
    return loomHash(`${parsed.type}\n${parsed.url || ''}\n${parsed.body}`);
  return getShotHash(parsed.kept, parsed.body);
}

if (typeof module !== 'undefined')
  module.exports = {
    INBOX_DIR,
    INBOX_KINDS,
    INBOX_FILE,
    UNSTAMPED_FILE,
    MEDIA_KINDS,
    makeInboxRecord,
    parseInboxRecord,
    isBlankShot,
    getShotHash,
    getMediaHash,
    getLinkHash,
    getParsedHash
  };
