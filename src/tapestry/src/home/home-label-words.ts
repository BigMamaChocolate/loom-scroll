// caps: none
// Tapestry (pure): Home, every card: a label names the KIND of card; it never says again what the title says (user,
// 2026-11-24: "Pipeline label repeats its title"). Two cases, one rule: a label whose tail after " · " is the title
// ("Pipeline · one note or two?" over "One note or two?") keeps only its kind ("Pipeline"); the line under it that says
// where the card comes from ("From Compound interest" over "Compound interest") is left out when the title already
// names that note. A label with no tail that only says the title ("Two notes" over "Two notes") is left out whole
// (tag ''): the card draws no label then.
// getHeadWords({ tag, from, title }) -> { tag, from } the words to draw (from is '' when it is left out)
// Tested in Node: test/home/home-label-words.test.js.

const TAIL_MARK = ' · ';
const FROM_WORD = /^from\s+/i;

/** @returns the words only: lower case, every mark turned into one space, no space at the ends */
const getPhrase = (text: string): string =>
  String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** @returns whether `inner` is `outer`, or sits inside it as whole words (both empty: false) */
const isPhraseIn = (inner: string, outer: string): boolean => !!inner && !!outer && ` ${outer} `.includes(` ${inner} `);

/** @returns whether two pieces of words say the same: one holds the other as a whole phrase */
const isSameWords = (first: string, second: string): boolean => {
  const one = getPhrase(first),
    two = getPhrase(second);
  return isPhraseIn(one, two) || isPhraseIn(two, one);
};

/** @returns the label to draw: a tail that repeats the title is dropped (the kind stays), a label that is only the
 *  title is dropped whole ('') */
function getTagWords(tag: string, title: string): string {
  const cut = tag.indexOf(TAIL_MARK);
  if (cut <= 0) return tag && title && isSameWords(tag, title) ? '' : tag;
  return title && isSameWords(tag.slice(cut + TAIL_MARK.length), title) ? tag.slice(0, cut) : tag;
}

/** @returns the label words and the "from" line to draw: a label tail that repeats the title is dropped (the kind
 *  stays), a label that is only the title is dropped whole (tag ''), and a "from" line that names the title's note is
 *  dropped */
function getHeadWords(card: { tag?: string; from?: string; title?: string }): { tag: string; from: string } {
  const from = String(card.from || ''),
    title = String(card.title || '');
  const isFromRepeat = !!from && !!title && isSameWords(from.replace(FROM_WORD, ''), title);
  return { tag: getTagWords(String(card.tag || ''), title), from: isFromRepeat ? '' : from };
}

/** The margin a label keeps from the card's right edge when it runs on one line, px (numbers.md inner margin). */
const LABEL_RIGHT_MARGIN = 32;

if (typeof module !== 'undefined') module.exports = { getHeadWords, LABEL_RIGHT_MARGIN };
