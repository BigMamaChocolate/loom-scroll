// caps: none
// Scratch month folds: the last 14 days stay open (every thought); older thoughts show only when kept, folded by month,
// newest month first ("October", "December 2025"). "Kept" is a predicate the caller passes (the keep rules are decided
// elsewhere). No counts in the output. Days without a date are left out. Pure (tested in Node:
// test/scratch-page/month-folds.test.js).
const { getDaysBetween, getDateParts, MONTHS } = require('./iso-date.js');

/** @typedef {import('./scratch-page.js').Day} Day */
/** @typedef {import('./scratch-page.js').Thought} Thought */
/** @typedef {{ date: string, thoughts: Thought[] }} OpenDay */
/** @typedef {{ date: string, thought: Thought }} FoldedThought */
/** @typedef {{ key: string, label: string, thoughts: FoldedThought[] }} Fold key 'YYYY-MM' */

const OPEN_DAYS = 14;
const MONTH_KEY_LENGTH = 7; // 'YYYY-MM'

/** @param {string} first @param {string} second ISO strings @returns {number} sort order, later string first */
function compareNewestFirst(first, second) {
  if (first === second) return 0;
  return first < second ? 1 : -1;
}

/** @param {string} day ISO day @param {string} today ISO day
 * @returns {string} 'October', or 'December 2025' for another year */
function getMonthLabel(day, today) {
  const parts = getDateParts(day);
  const name = MONTHS[parts.month - 1];
  return parts.year === getDateParts(today).year ? name : `${name} ${parts.year}`;
}

/** @param {Day} day @returns {Thought[]} */
function getThoughts(day) {
  return /** @type {Thought[]} */ (day.items.filter((item) => item.kind === 'thought'));
}

/** @param {Day[]} days the page's days @param {string} today ISO day @param {(thought: Thought) => boolean} isKept
 * @returns {{ open: OpenDay[], folds: Fold[] }} open: days up to 14 days old (and later ones), in page order; folds:
 * kept thoughts of older days by month, newest month first and newest day first inside a month */
function groupDays(days, today, isKept) {
  const open = [];
  const byMonth = new Map();
  for (const day of days) {
    if (!day.date) continue;
    if (getDaysBetween(day.date, today) <= OPEN_DAYS) {
      open.push({ date: day.date, thoughts: getThoughts(day) });
      continue;
    }
    const key = day.date.slice(0, MONTH_KEY_LENGTH);
    for (const thought of getThoughts(day).filter(isKept)) {
      if (!byMonth.has(key)) byMonth.set(key, { key, label: getMonthLabel(day.date, today), thoughts: [] });
      byMonth.get(key).thoughts.push({ date: day.date, thought });
    }
  }
  const folds = [...byMonth.values()].sort((first, second) => compareNewestFirst(first.key, second.key));
  for (const fold of folds) fold.thoughts.sort((first, second) => compareNewestFirst(first.date, second.date));
  return { open, folds };
}

if (typeof module !== 'undefined') {
  module.exports = { groupDays, getMonthLabel };
}
