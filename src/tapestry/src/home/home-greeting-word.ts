// caps: none
// Tapestry (view): Home: the greeting's first word built for the opening, shared by the phone and the desktop. GOOD is
// a G slot, the linked OO as ONE text node in its own span, and a D slot. The slots hold the final letters, as plain
// inline spans; while the opening plays the css draws the roll with pseudo-elements whose letters come from data
// attributes (data-from on a slot: L or M; data-first / data-last on the word: G and D): no text is added to the page.

const PAIR_FROM = 1;
const PAIR_TO = 3;

/** @param word e.g. "Good" or "GOOD" @returns {string[]} [first letter, the two O's the font links, last letter] */
function splitGoodWord(word: string): string[] {
  return [word.charAt(0), word.slice(PAIR_FROM, PAIR_TO), word.slice(PAIR_TO)];
}

/** @param parent the greeting element @param cls extra classes for the word @param parts [first letter, the linked
 * pair, last letter] @param marks [the letter the first slot starts as, the letter the last slot starts as] @param attr
 * attributes for the word @returns the word's element */
function drawGreetingWord(
  parent: any,
  { cls, parts, marks, attr }: { cls: string; parts: string[]; marks: string[]; attr?: Record<string, string> }
) {
  const [first, pair, last] = parts,
    // (the final letters sit on the word for its ::before / ::after, the starting ones on their slots)
    word = parent.createSpan({ cls: 'wh-wm-word ' + cls, attr: { ...attr, 'data-first': first, 'data-last': last } });
  word.createSpan({ cls: 'wh-wm-slot wh-wm-slot-a', text: first, attr: { 'data-from': marks[0] } });
  word.createSpan({ cls: 'wh-wm-oo', text: pair });
  word.createSpan({ cls: 'wh-wm-slot wh-wm-slot-b', text: last, attr: { 'data-from': marks[1] } });
  return word;
}

if (typeof module !== 'undefined') module.exports = { drawGreetingWord, splitGoodWord };
