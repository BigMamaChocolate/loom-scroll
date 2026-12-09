// caps: none
// Tapestry (pure): the phone hero's rolls. Which clock cells changed when the minute changed, whether the date line
// rolls, and what the greeting does when the day part changes. No DOM here; the view that draws them is
// home-roll-view.ts. Tested in Node: tapestry/test/home/home-roll-plan.test.js.

type CellRoll = { index: number; from: string; to: string };

/** @param before the clock text last drawn ("2:41"), or null on the first draw @param after the clock text now
 * @returns {CellRoll[]} the cells that roll: only those whose character changed. When the text changes length (9:59 to
 * 10:00) every cell of the new text rolls, the old characters lining up from the right. Nothing rolls on the first
 * draw. */
function getClockRolls(before: string | null, after: string): CellRoll[] {
  if (before === null || before === after) return [];
  const gap = after.length - before.length,
    isSameLength = gap === 0;
  return Array.from(after)
    .map((char, index) => ({ index, from: before.charAt(index - gap), to: char }))
    .filter((roll) => !isSameLength || roll.from !== roll.to);
}

/** @returns {boolean} the date line rolls: it was drawn before and it now says something else */
function getLineRoll(before: string | null, after: string): boolean {
  return before !== null && before !== after;
}

const getFirstWord = (text: string): string => text.split(' ')[0].toUpperCase();

/** @param before the greeting last drawn ("Good afternoon"), or null @param after the greeting now
 * @returns {'none'|'word2'|'redraw'} nothing to do; only the second word rolls (GOOD, with its linked OO, is not
 * touched); or the whole greeting is drawn again (the first draw, or a different first word) */
function getGreetingRoll(before: string | null, after: string): 'none' | 'word2' | 'redraw' {
  if (before === null) return 'redraw';
  if (before === after) return 'none';
  return getFirstWord(before) === getFirstWord(after) ? 'word2' : 'redraw';
}

if (typeof module !== 'undefined') module.exports = { getClockRolls, getLineRoll, getGreetingRoll };
