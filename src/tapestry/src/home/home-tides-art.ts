// caps: none
// Tapestry (view): Home: Art folder pictures for the scroll (the tides). One to two full art cards per tide (three
// cards): which cards is decided by home-tides-art-slots.ts, the same rule on the phone and the desktop (user,
// 2026-11-09: full art cards did not show up enough). Art folder only, no internet; each card gets a different picture.
// The pictures are dealt in a shuffle seeded by the day, so a redraw deals the same ones. Each picture once while the
// folder has enough; a short folder starts over, but never the same picture on two tides in a row.
// The existing rules still decide what shows: one full picture per row, the rest tonal (home-tides-rows.ts), and the
// between-rows pass (home-look-between.ts).
// On the phone (option isLean) the picture goes to the tide's full body card (a memory, a photo, a place...: shuttle
// tag-lean.ts), and a tide with none takes no picture; elsewhere it goes to the first card.
// getTideArt(cards, art, { seed, skip, isLean }) -> the cards, those without a picture now with
// { path, note, isArt: true }
// Tested in Node: tapestry/test/home/home-tides-art.test.js.
const { getWhIsImagePath } = require('../art/images.ts');
const { getWhSeed } = require('../art/art.ts');
const { TIDE_SIZE } = require('./home-tides-constants.ts');
const { getArtSlots } = require('./home-tides-art-slots.ts');

type ArtItem = { path: string; label?: string };
type TideArtOptions = { seed?: string; skip?: string[]; isLean?: boolean };

/** The tide cards, each without a picture given one from the Art folder; the same list when there is no art. */
function getTideArt(cards: any[], art: ArtItem[] | undefined, options: TideArtOptions = {}): any[] {
  const own = new Set(cards.map((card) => card.pic && card.pic.path).filter(Boolean));
  const skip = new Set([...(options.skip || []), ...own]);
  const seed = String(options.seed || '');
  const deck = (art || [])
    .filter((item) => item && getWhIsImagePath(item.path) && !skip.has(item.path))
    .sort((left, right) => getWhSeed(seed + left.path) - getWhSeed(seed + right.path));
  if (!deck.length) return cards;
  let next = 0,
    last = '';
  return cards.map((card, index) => {
    const first = index - (index % TIDE_SIZE.cards);
    const tide = cards.slice(first, first + TIDE_SIZE.cards);
    const tideOwn = tide.find((each) => each.pic && each.pic.path);
    if (tideOwn) last = tideOwn.pic.path;
    if (!getArtSlots(tide, { isLean: !!options.isLean, deckSize: deck.length }).includes(index - first)) return card;
    let item = deck[next % deck.length];
    if (item.path === last && deck.length > 1) item = deck[++next % deck.length];
    next++;
    last = item.path;
    return { ...card, pic: { path: item.path, note: (card.paths || [])[0] || '', isArt: true } };
  });
}

if (typeof module !== 'undefined') module.exports = { getTideArt };
