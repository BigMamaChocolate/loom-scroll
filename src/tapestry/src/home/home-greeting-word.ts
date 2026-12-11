// caps: none
// Tapestry (view): Home: the greeting's first word built for the opening, shared by the phone and the desktop. GOOD is
// a G slot, the linked OO as ONE text node in its own span, and a D slot. The slots hold the real letters, as plain
// inline spans (the opening fades the word in as it is).

const PAIR_FROM = 1;
const PAIR_TO = 3;

/** @param word e.g. "Good" or "GOOD" @returns {string[]} [first letter, the two O's the font links, last letter] */
function splitGoodWord(word: string): string[] {
  return [word.charAt(0), word.slice(PAIR_FROM, PAIR_TO), word.slice(PAIR_TO)];
}

/** @param parent the greeting element @param cls extra classes for the word @param parts [first letter, the linked
 * pair, last letter] @param attr attributes for the word @returns the word's element */
function drawGreetingWord(
  parent: any,
  { cls, parts, attr }: { cls: string; parts: string[]; attr?: Record<string, string> }
) {
  const [first, pair, last] = parts,
    word = parent.createSpan({ cls: 'wh-wm-word ' + cls, attr: { ...attr } });
  word.createSpan({ cls: 'wh-wm-slot wh-wm-slot-a', text: first });
  word.createSpan({ cls: 'wh-wm-oo', text: pair });
  word.createSpan({ cls: 'wh-wm-slot wh-wm-slot-b', text: last });
  return word;
}

if (typeof module !== 'undefined') module.exports = { drawGreetingWord, splitGoodWord };
