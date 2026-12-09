// caps: none
// Tapestry (view): Work Home, Look 2: which real card goes in which slot of the Feed board, and where each slot sits.
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-look-slots.test.js.
// The board is 1480 px of content wide; positions here are board pixels (x from the left of the content, y from the
// top of the row's first line). A card that is missing closes its slot up: the neighbours share the room and keep one
// 20 px gutter, never a hole. Missing art is a tonal card with nothing on it.
// The rows are recipes (data), run by home-look-recipes.ts: home-look-slots-top (Headlines), -mid (Projects, Needs
// you), -low (Learn, Inspiration, Look back). Cards with no slot: home-look-more.ts ("See all").
const { LOOK_GUTTER } = require('../art/look-tokens.ts');
const { getLookNarrow } = require('./home-look-narrow.ts');
const { getFreedArt, getSortedCards, getTakenArt } = require('./home-look-pack.ts');
const { getRecipeRow } = require('./home-look-recipes.ts');
const { addMore } = require('./home-look-more.ts');
const { HEADLINES } = require('./home-look-slots-top.ts');
const { NEEDS, PROJECTS } = require('./home-look-slots-mid.ts');
const { BACK, INSPIRATION, LEARN } = require('./home-look-slots-low.ts');
import type { Recipe, Row, RowContext, SlotInput } from '../types/look-pack';

const LOOK_BOARD_W = 1480;

// the board's order; the end bar (the Look back recipe without a recap) closes it
const RECIPES: Recipe[] = [HEADLINES, PROJECTS, NEEDS, LEARN, INSPIRATION, BACK];
const ORDER = [...RECIPES.map((recipe) => recipe.key), 'end'];

// a card with no slot goes to the row whose recipe lists its type as an overflow
const ROW_OF: Record<string, string> = {};
for (const recipe of RECIPES) for (const type of recipe.overflow ?? []) ROW_OF[type] = recipe.key;
const OVERFLOW_TYPES = Object.keys(ROW_OF);

/**
 * The rows of the Feed board for this data, in the board's order, each part with its source, place and tone. `total` is
 * the feed's width: the board's 1480 gives the board's exact numbers; another width packs the same slots into it (the
 * heights stay, circles stay circles).
 */
function getLookRows(input: SlotInput, total = LOOK_BOARD_W, options: LookOptions = {}): Row[] {
  // (a picture card no slot draws gives its image back to the spare art; then a first pass finds what the cards on art
  // take, and the last lets a picture slot with no picture card left have the spare art beyond that, so no slot is a
  // tonal tile while an image sits unused)
  const freed = getFreedArt(input, getRowsOnce(input, total, options));
  return getRowsOnce(freed, total, { ...options, artReserve: getTakenArt(getRowsOnce(freed, total, options)) });
}

/** `isSeatGiven` (desktop only; the phone and the board's size refs leave it off): a card with no data gives its seat
 *  to the row's next card with content (laws 39 and 52, home-look-seats.ts). */
type LookOptions = { isSeatGiven?: boolean };

function getRowsOnce(input: SlotInput, total: number, options: LookOptions & { artReserve?: number } = {}): Row[] {
  const { artReserve } = options;
  const sort = getSortedCards(input),
    artPool = (input.art ?? []).slice(),
    // (Thin notes sit on art, and Needs you comes after the rows that use the spare art up: one is held back)
    thinArt = input.cards.some((card) => card.type === 'thin') ? artPool.pop() : undefined,
    context: RowContext = {
      sort,
      pool: sort.pics.slice(),
      artPool,
      ...(thinArt ? { artKept: { thin: thinArt } } : {}),
      // (the held-back picture is already counted in what the cards on art took)
      artReserve: artReserve !== undefined && thinArt ? Math.max(0, artReserve - 1) : artReserve,
      total,
      others: OVERFLOW_TYPES,
      ...(options.isSeatGiven ? { rowOf: ROW_OF } : {})
    },
    rows: Row[] = [];
  for (const recipe of RECIPES) {
    const row = getRecipeRow(recipe, input, context);
    if (row) rows.push(row);
  }
  // (what a row has no slot for waits behind its "See all": the cards of its type; every project has its own cover)
  const open = input.open ?? [];
  return addMore(rows, { sort, total, rowOf: ROW_OF, open }).sort(
    (earlier, later) => ORDER.indexOf(earlier.key) - ORDER.indexOf(later.key)
  );
}

if (typeof module !== 'undefined') module.exports = { LOOK_BOARD_W, LOOK_GUTTER, getLookNarrow, getLookRows };
