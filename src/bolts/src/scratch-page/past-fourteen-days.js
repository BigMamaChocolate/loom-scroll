// caps: none
// Scratch past 14 days: the untouched thoughts older than 14 days, the ones that rest (the move itself is another
// step). Untouched = not kept, not sent on and not a Todo still waiting (a Todo filed into a project is untouched).
// Oldest first. Days with no date are left alone. Pure (tested in Node: test/scratch-page/past-fourteen-days.test.js).
const { getDaysBetween } = require('./iso-date.js');
const { TODO_TAG } = require('./scratch-label.js');

/** @typedef {import('./scratch-page.js').Day} Day */
/** @typedef {import('./scratch-page.js').Thought} Thought */
/** @typedef {{ date: string, thought: Thought }} DatedThought */

const OPEN_DAYS = 14;

/** @param {Thought} thought @param {(thought: Thought) => boolean} isKept
 * @returns {boolean} true when the thought is neither kept nor sent on */
function isUntouched(thought, isKept) {
  const stamp = thought.stamp || {};
  // (a Todo still on the page is a live task; filed into a project it is only a record and rests like any thought)
  const isLiveTodo = thought.label === TODO_TAG && !stamp.filedTo;
  return !isKept(thought) && !stamp.sentOn && !isLiveTodo;
}

/** @param {Day[]} days the page's days @param {string} today ISO day @param {(thought: Thought) => boolean} isKept
 * @returns {DatedThought[]} untouched thoughts of days over 14 days old, oldest day first, page order within a day */
function getRestingThoughts(days, today, isKept) {
  const resting = [];
  for (const day of days) {
    if (!day.date || getDaysBetween(day.date, today) <= OPEN_DAYS) continue;
    for (const item of day.items) {
      const thought = /** @type {Thought} */ (item);
      if (item.kind === 'thought' && isUntouched(thought, isKept)) resting.push({ date: day.date, thought });
    }
  }
  // Array.prototype.sort is stable, so thoughts of one day keep their page order
  return resting.sort((first, second) => (first.date === second.date ? 0 : first.date < second.date ? -1 : 1));
}

if (typeof module !== 'undefined') {
  module.exports = { getRestingThoughts, isUntouched };
}
