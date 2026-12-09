// caps: none
// Scratch names-a-day adapter: builds the namesDay(thought) predicate that keep-rules.js takes. A thought names a day
// when the day finder (find-day-in-text.js) finds one in its text, counted from the stamp's written day, or from the
// day it sits under when it has no stamp. Pure (tested in Node: test/scratch-page/names-day.test.js).
const { findDayInText } = require('./find-day-in-text.js');

/** @typedef {import('./scratch-page.js').Day} Day */
/** @typedef {import('./scratch-page.js').Thought} Thought */

/** @param {Day[]} [days] the page's days
 * @returns {(thought: Thought) => boolean} true when the thought names a day */
function makeNamesDay(days = []) {
  const dayOf = new Map();
  for (const day of days) for (const item of day.items) dayOf.set(item, day.date);
  return (thought) => {
    const written = (thought.stamp && thought.stamp.written) || dayOf.get(thought);
    return written ? findDayInText(thought.text, written) !== null : false;
  };
}

if (typeof module !== 'undefined') {
  module.exports = { makeNamesDay };
}
