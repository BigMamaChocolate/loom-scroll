// caps: none
// Tapestry (view): Home, Look 2, desktop: the words of an empty card that stays in its seat (design laws 39 and 52):
// the rules' "Nothing here today", never a line that explains the app ("Fills from your events."), which is the wrong
// text for a seat. A card with a button, other words and the model-down words keep theirs; a card with no hint keeps
// the same words (home-empty-words.ts). Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/home/home-look-empty-line.test.js.
const { EMPTY_WORDS } = require('./home-empty-words.ts');

type Hint = { line: string; button: unknown } | null | undefined;

const EXPLAINS = /^Fills from your events/;

/** The line an empty desktop card shows, from its hint (the empty-hint bolt's). */
function getEmptyLine(hint: Hint): string {
  if (!hint) return EMPTY_WORDS;
  // (a card with no line and no button, like Best guess, says the usual words rather than nothing)
  return !hint.button && (!hint.line || EXPLAINS.test(hint.line)) ? EMPTY_WORDS : hint.line;
}

if (typeof module !== 'undefined') module.exports = { getEmptyLine };
