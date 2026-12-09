// caps: none
// Scratch thought fade: how faded a thought looks, from its age in days. Four steps: 0 (full ink), 0.25, 0.5, 0.75,
// and 1 once it is past 14 days. A kept thought never fades; "kept" already covers thoughts that name a day. The view
// decides what a level looks like. Pure (tested in Node: test/scratch-page/thought-fade.test.js).

const FULL_INK_DAYS = 3;
const FADE_STEPS = [
  { upToDay: 7, level: 0.25 },
  { upToDay: 10, level: 0.5 },
  { upToDay: 14, level: 0.75 }
];
const MOST_FADED = 1;

/** @param {number} ageDays whole days since the thought's day (0 = today) @param {boolean} isKept
 * @returns {number} the fade level, 0 to 1 */
function getFadeLevel(ageDays, isKept) {
  if (isKept || ageDays <= FULL_INK_DAYS) return 0;
  const step = FADE_STEPS.find((each) => ageDays <= each.upToDay);
  return step ? step.level : MOST_FADED;
}

if (typeof module !== 'undefined') {
  module.exports = { getFadeLevel };
}
