// caps: none
// Shuttle: tags as accounts (the phone feed's posts). Each card that shows a tagged note has an "account": the note's
// first tag in the user's Tags table order. The table is the settings value `tagAccounts`:
//   { order: [tag], show: { tag: 'all' | 'back' | 'muted' } }   (no avatars: the user removed them, 2026-11-09)
// ('back' = Look back only; muted = nowhere; no entry = everywhere). Tags are lower case, no #.
//   getCleanTagAccounts(raw) -> the table, cleaned (an older saved `avatar` key is dropped).
//   getTagTable(table, seenTags) -> the Settings rows [{ tag, name, show }]: the saved order, then the
//   tags seen in notes but not saved, A to Z.
//   getAccountTag(tags, table) -> the account tag of a note ('' for none); workflow tags (zettel, inbox, status/...)
//   are never accounts. getAccountName(tag), hasDigits(name), getAccount(tags, table) -> { tag, name, isPlain } | null
//   (isPlain = the name has a digit, so it is drawn in Inter: Cinzel's 1 reads as I).
//   isTagShown(tags, table, place) place 'feed' | 'back': false when any tag is muted; true only for 'back' when
//   any is Look back only.
//   getShortDate(dateMs, nowMs) -> "Nov 9" this year, "Nov 9, 2024" another year; '' for no date.
// Pure: no Obsidian, no DOM. Tested in Node: shuttle/test/home/tag-accounts.test.js.
const { getIsSkipped, getWords } = require('../maps/scroll-label.ts');

const SHOW_VALUES = ['all', 'back', 'muted'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type Show = 'all' | 'back' | 'muted';
type TagAccounts = { order: string[]; show: Record<string, Show> };

const getRecord = (raw: unknown): Record<string, any> =>
  raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, any>) : {};

/** A tag as the table keeps it: trimmed, no leading #, lower case ('' for anything that is not text). */
const getCleanTag = (tag: unknown): string =>
  typeof tag === 'string' ? tag.trim().replace(/^#/, '').toLowerCase() : '';

function getCleanTagAccounts(raw: unknown): TagAccounts {
  const record = getRecord(raw);
  const order = [...new Set((Array.isArray(record.order) ? record.order : []).map(getCleanTag).filter(Boolean))];
  const show: Record<string, Show> = {};
  for (const [key, value] of Object.entries(getRecord(record.show)))
    if (getCleanTag(key) && SHOW_VALUES.includes(value as string)) show[getCleanTag(key)] = value as Show;
  return { order: order as string[], show };
}

const getAccountName = (tag: string): string => getWords(tag);
const hasDigits = (name: string): boolean => /\d/.test(name);

function getTagTable(table: TagAccounts, seenTags: readonly string[]) {
  const saved = getCleanTagAccounts(table);
  const unsaved = [...new Set((seenTags || []).map(getCleanTag).filter(Boolean))]
    .filter((tag) => !saved.order.includes(tag))
    .sort();
  return [...saved.order, ...unsaved].map((tag) => ({
    tag,
    name: getAccountName(tag),
    show: saved.show[tag] || 'all'
  }));
}

function getAccountTag(tags: unknown, table: TagAccounts): string {
  const order = getCleanTagAccounts(table).order;
  const own = [...new Set((Array.isArray(tags) ? tags : []).map(getCleanTag).filter(Boolean))].filter(
    (tag) => !getIsSkipped(tag)
  );
  const rank = (tag: string, position: number) => (order.includes(tag) ? order.indexOf(tag) : order.length + position);
  let best = '';
  let bestRank = Infinity;
  own.forEach((tag, position) => {
    if (rank(tag, position) < bestRank) [best, bestRank] = [tag, rank(tag, position)];
  });
  return best;
}

function getAccount(tags: unknown, table: TagAccounts) {
  const tag = getAccountTag(tags, table);
  if (!tag) return null;
  const name = getAccountName(tag);
  return { tag, name, isPlain: hasDigits(name) };
}

function isTagShown(tags: unknown, table: TagAccounts, place: 'feed' | 'back'): boolean {
  const show = getCleanTagAccounts(table).show;
  const own = (Array.isArray(tags) ? tags : []).map(getCleanTag).filter(Boolean);
  if (own.some((tag) => show[tag] === 'muted')) return false;
  return place === 'back' || !own.some((tag) => show[tag] === 'back');
}

function getShortDate(dateMs: number, nowMs: number): string {
  if (!dateMs || !Number.isFinite(dateMs)) return '';
  const date = new Date(dateMs);
  const day = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  return date.getFullYear() === new Date(nowMs).getFullYear() ? day : `${day}, ${date.getFullYear()}`;
}

if (typeof module !== 'undefined')
  module.exports = {
    MONTHS,
    getCleanTag,
    getCleanTagAccounts,
    getTagTable,
    getAccountTag,
    getAccountName,
    hasDigits,
    getAccount,
    isTagShown,
    getShortDate
  };
