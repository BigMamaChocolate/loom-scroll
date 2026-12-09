// caps: none
// Tapestry (view): Home, the phone's topic filter: narrowing the tide cards by ONE tag, BEFORE any row is laid out
// (home-tides.ts hands the narrowed list to getTideRows; nothing is hidden inside a layout that is already built).
//   - Only the cards whose note carries the tag.
//   - A note dealt a second time (card id `forgotten:<path>:<round>` from round 2) is left out: under a topic the
//     scroll ends once every note has had its turn.
//   - While more notes can still come, only whole tides of three are kept (a half tide would be laid out, then laid
//     out again when its next card arrives). Once no note is left every card is kept, a last short tide included.
//   getTagFeed(cards, { topic, asked }) -> { cards, isExhausted }   ('' topic: the very same cards, never exhausted)
//   getTagAsked(count, isExhausted) -> the `asked` the end-card logic (home-tides-rows.ts getTideEnd) is given
//   isRepeatCard(card) -> whether the card is a note's second (or later) round
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tag-filter-cards.test.js.
const { getTagKey } = require('./home-tag-topics.ts');
const { getTideEnd } = require('./home-tides-rows.ts');
const { TIDE_SIZE } = require('./home-tides-constants.ts');

const FIRST_REPEAT_ROUND = 2;

type TagCard = { id?: string; leanTags?: string[] };

/** Whether a card is a note dealt again (its id ends in `:<round>`, round 2 or more). */
function isRepeatCard(card: TagCard): boolean {
  const found = /^forgotten:.*:(\d+)$/.exec(card.id || '');
  return !!found && Number(found[1]) >= FIRST_REPEAT_ROUND;
}

const hasTag = (card: TagCard, topic: string): boolean => (card.leanTags || []).some((tag) => getTagKey(tag) === topic);

/** The cards a topic shows, and whether the scroll has nothing more to load. `asked` is the host's tide count. */
function getTagFeed(
  cards: TagCard[],
  options: { topic: string; asked: number }
): { cards: TagCard[]; isExhausted: boolean } {
  const { topic, asked } = options;
  if (!topic) return { cards, isExhausted: false };
  // (a second round: every note was seen once; fewer cards than asked: the vault had no more)
  const isExhausted = cards.some(isRepeatCard) || getTideEnd(cards.length, asked).isDone;
  const own = cards.filter((card) => !isRepeatCard(card) && hasTag(card, topic));
  if (isExhausted) return { cards: own, isExhausted };
  const whole = own.length - (own.length % TIDE_SIZE.cards);
  return { cards: own.slice(0, whole), isExhausted };
}

/** What getTideEnd is asked: the tides shown while more can come (nothing is "done"), one more once nothing can. */
function getTagAsked(count: number, isExhausted: boolean): number {
  return Math.ceil(count / TIDE_SIZE.cards) + (isExhausted ? 1 : 0);
}

if (typeof module !== 'undefined') module.exports = { getTagFeed, getTagAsked, isRepeatCard };
