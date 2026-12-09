// caps: none
// Bolts (pure): which tagged notes every Off Home card (and the scroll) skips: a note tagged #loom/never or #done,
// or one whose `loom-later` front matter date is still ahead. Days are the local calendar day.
// getDayOf(atMs) -> "YYYY-MM-DD"; getTomorrow(atMs) -> the next day's; getIsSkipped({ tags, fm }, atMs) -> boolean
//   (tags lower case, no #; fm.loom-later = a "YYYY-MM-DD" text or a Date)
// Tested in Node (test/tag-skip/tag-skip.test.js).

const SKIP_TAGS = ['loom/never', 'done'];
const DAY_TEXT = /^\d{4}-\d{2}-\d{2}/;
const PAD = 2;
const NOON = 12;

const getPadded = (value: number): string => String(value).padStart(PAD, '0');
const getDayOf = (atMs: number): string => {
  const date = new Date(atMs);
  return `${date.getFullYear()}-${getPadded(date.getMonth() + 1)}-${getPadded(date.getDate())}`;
};
const getTomorrow = (atMs: number): string => {
  const date = new Date(atMs);
  return getDayOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, NOON).getTime());
};

/** @returns the later date as "YYYY-MM-DD", or '' when there is none or it is no date */
function getLaterDay(value: unknown): string {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : getDayOf(value.getTime());
  const text = typeof value === 'string' ? value.trim() : '';
  return DAY_TEXT.test(text) ? text.slice(0, 'YYYY-MM-DD'.length) : '';
}

function getIsSkipped(note: { tags?: string[]; fm?: Record<string, unknown> }, atMs: number): boolean {
  if ((note.tags || []).some((tag) => SKIP_TAGS.includes(tag))) return true;
  const later = getLaterDay((note.fm || {})['loom-later']);
  return !!later && later > getDayOf(atMs);
}

if (typeof module !== 'undefined') module.exports = { getDayOf, getTomorrow, getIsSkipped };
