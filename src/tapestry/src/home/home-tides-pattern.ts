// caps: none
/* eslint-disable no-magic-numbers --
   the seeded random numbers' own constants (FNV-1a, mulberry32), and every other tide on the phone. */
// Tapestry (view): Home: the Pattern (design law 67, the Runner). It deals each tide under today a Motif from the
// approved catalog (art/look-catalog.ts), or none (plain boxes). Random but seeded from the date and the tide number,
// so a rebuild or a resize never reshuffles what the user already saw. A shuffle-bag: no Motif comes back until every
// Motif that fits has had its turn, and never within three screens of its last showing. A Motif fits a tide when its
// card parts are the tide's cards, or one more (that one shows its tonal tile; the split T, 384, two more); none
// fits a tide of one note. The phone deals only its own boards, and only to every other tide: two shapes never sit
// back to back there (phone rule P4; the user, 2026-11-07). Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/home/home-tides-pattern.test.js.
const { countCardParts, getMotifBoard, getSpareParts, listMotifKeys } = require('../art/look-motif-board.ts');
const { getCatalogFacts } = require('../art/look-catalog-facts.ts');

type Platform = 'desktop' | 'phone';
type Deal = { key: string | null; h: number };

/** A screen's height in board pixels, and how many of them a Motif waits before it may show again. */
const SCREEN_H = { desktop: 900, phone: 844 };
const SCREENS_APART = 3;
/** The height of a plain tide (an airy row and a heavy row; on the phone three cards in a column), and one gutter. */
const PLAIN_H = { desktop: 640, phone: 840 };
const GUTTER = { desktop: 20, phone: 28 };
const SEED_STEP = 0x9e3779b9;

/** A string as a 32-bit seed (FNV-1a). */
function getSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  return hash >>> 0;
}

/** Seeded random numbers in [0, 1) (mulberry32). */
function makeRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A list in a seeded order. */
function shuffle<T>(list: T[], seed: number): T[] {
  const random = makeRandom(seed),
    out = list.slice();
  for (let index = out.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [out[index], out[other]] = [out[other], out[index]];
  }
  return out;
}

/** Whether every part of a Motif is as wide as the board, so on the phone each card has a row of its own: a narrow card
 *  beside a wide one is not drawn on a phone (the user, 2026-11-08). Always true off the phone. */
function isFullWidth(key: string, platform: Platform): boolean {
  if (platform !== 'phone') return true;
  const facts = getCatalogFacts(key, platform);
  if (facts) return facts.isFull;
  const board = getMotifBoard(key, platform);
  return !!board && board.parts.every((part: { rect: { w: number } }) => part.rect.w >= board.w);
}

/** How many card parts a Motif has on a platform at its catalog size (the written-down facts, else the layout). */
const getCardParts = (key: string, platform: Platform): number =>
  getCatalogFacts(key, platform)?.cards ?? countCardParts(key, platform);

/** A Motif's board height at its catalog size (0 where it has none). */
const getBoardHeight = (key: string, platform: Platform): number =>
  getCatalogFacts(key, platform)?.h ?? getMotifBoard(key, platform)?.h ?? 0;

/** The Motifs that fit a tide of `count` cards on a platform, in catalog order. */
function listFitting(count: number, platform: Platform): string[] {
  if (count < 2) return [];
  return listMotifKeys().filter((key: string) => {
    if (!isFullWidth(key, platform)) return false;
    const parts = getCardParts(key, platform);
    return parts >= count && parts <= count + getSpareParts(key);
  });
}

/** Whether a tide on the phone may take a Motif (every other tide, the first one first). */
const isShapeTide = (tide: number, platform: Platform): boolean => platform !== 'phone' || tide % 2 === 1;

/** The Motif of each tide (1-based, in order), from the cards each tide has. `date` is the day ('2026-11-07'). */
function getMotifDeals(counts: number[], options: { date: string; platform: Platform }): (string | null)[] {
  const { date, platform } = options,
    room = SCREEN_H[platform] * SCREENS_APART,
    shown = new Map<string, number>(), // (each Motif's last bottom, in board pixels from the first tide's top)
    bags = new Map<number, { left: string[]; round: number }>(),
    deals: Deal[] = [];
  let top = 0;
  counts.forEach((count, index) => {
    const tide = index + 1,
      pool = isShapeTide(tide, platform) ? listFitting(count, platform) : [];
    if (!pool.length) {
      deals.push({ key: null, h: PLAIN_H[platform] });
      top += PLAIN_H[platform] + GUTTER[platform];
      return;
    }
    let bag = bags.get(count);
    if (!bag || !bag.left.length) {
      const round = bag ? bag.round + 1 : 0;
      bag = { left: shuffle(pool, getSeed(`${date}|${platform}|${count}|${round}`) ^ (round * SEED_STEP)), round };
      bags.set(count, bag);
    }
    const isClear = (key: string): boolean => !shown.has(key) || top - (shown.get(key) as number) >= room;
    const found = bag.left.findIndex(isClear),
      key = found < 0 ? null : bag.left.splice(found, 1)[0],
      height = (key && getBoardHeight(key, platform)) || PLAIN_H[platform];
    deals.push({ key, h: height });
    if (key) shown.set(key, top + height);
    top += height + GUTTER[platform];
  });
  return deals.map((deal) => deal.key);
}

/** The Motifs to try for one tide, in order: the dealt one (if any), then every other Motif that fits its cards, in a
 *  seeded order (the date, the tide and the card count: the same on every draw). For a tide whose dealt Motif could
 *  not hold its cards at this width, or its liked video (home-tides-video.ts). */
function getMotifCandidates(
  count: number,
  options: { date: string; platform: Platform; tide: number; first: string | null }
): string[] {
  const { date, platform, tide, first } = options,
    rest = listFitting(count, platform).filter((key) => key !== first),
    order = shuffle(rest, getSeed(`${date}|${platform}|${count}|retry|${tide}`));
  return first ? [first, ...order] : order;
}

if (typeof module !== 'undefined')
  module.exports = { SCREEN_H, SCREENS_APART, getMotifCandidates, getMotifDeals, isShapeTide, listFitting };
