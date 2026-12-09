// caps: none
// Tapestry (view): Home, the phone's topic filter: which parts of the page are drawn. With a topic picked, today's
// cards (Now, Capture, the screenshot card, Recap and every other today row) are not drawn at all, only the tides
// narrowed to the tag; a finished, empty list says "Nothing here today" (design laws, Words).
//   getFeedSections({ topic, cardCount, isExhausted }) -> { isTodayShown, emptyLine }
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tag-filter-sections.test.js.

const { EMPTY_WORDS } = require('./home-empty-words.ts');

const EMPTY_LINE = EMPTY_WORDS;

/** What the feed draws for this topic ('' is Everything); `cardCount` is the narrowed tide cards. */
function getFeedSections(state: { topic: string; cardCount: number; isExhausted: boolean }): {
  isTodayShown: boolean;
  emptyLine: string;
} {
  const { topic, cardCount, isExhausted } = state;
  return { isTodayShown: !topic, emptyLine: topic && !cardCount && isExhausted ? EMPTY_LINE : '' };
}

if (typeof module !== 'undefined') module.exports = { getFeedSections, EMPTY_LINE };
