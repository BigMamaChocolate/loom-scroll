// caps: none
/* eslint-disable id-length --
   the Feed board's gutter and slot sizes are the design pack's numbers (design-pack/look2/make-look.js). */
// Tapestry (view): Work Home, Look 2: the shared pieces of the slot rows: the types, packing items side by side, and
// sorting the real cards for the slots. Pure: no Obsidian, no DOM. Tested in Node:
// tapestry/test/home/home-look-pack.test.js. The rows by band are home-look-slots-top / -mid / -low.
const { LOOK_GUTTER } = require('../art/look-shapes.ts');
import type {
  ArtImage,
  Packable,
  Part,
  PictureSource,
  Rect,
  Row,
  Slot,
  SlotCard,
  SlotInput,
  Sorted,
  Source
} from '../types/look-pack';

const isPicture = (card: SlotCard): boolean => !!card.isImageOnly || card.type === 'picture' || card.kind === 'picture';

/** x and w for each item: fixed ones keep their width, the others share what is left in proportion to their
 *  natural width. */
function pack(items: Packable[], total: number): Record<string, Slot> {
  const gaps = Math.max(0, items.length - 1) * LOOK_GUTTER,
    fixedW = items.filter((item) => item.isFixed).reduce((sum, item) => sum + item.natW, 0),
    flexNat = items.filter((item) => !item.isFixed).reduce((sum, item) => sum + item.natW, 0),
    room = total - gaps - fixedW,
    factor = flexNat ? room / flexNat : 1;
  const out: Record<string, Slot> = {};
  let left = 0,
    flexSoFar = 0;
  for (const item of items) {
    // (rounded from the running total, so the widths add up to the room exactly)
    let w = item.natW;
    if (!item.isFixed) {
      const before = Math.round(flexSoFar * factor);
      flexSoFar += item.natW;
      w = Math.round(flexSoFar * factor) - before;
    }
    out[item.id] = { x: left, w };
    left += w + LOOK_GUTTER;
  }
  return out;
}

const shift = (rect: Rect, dx: number, dy: number): Rect => ({ x: rect.x + dx, y: rect.y + dy, w: rect.w, h: rect.h });
const getBottomOf = (parts: Part[]): number => parts.reduce((low, part) => Math.max(low, part.rect.y + part.rect.h), 0);

// the pictures, handed out in the order the slots appear; none left = a tonal card with no art
function getPictureSource(pool: SlotCard[]): PictureSource {
  const next = pool.shift();
  return next
    ? { source: { kind: 'card', cardId: next.id }, tone: 'pic' }
    : { source: { kind: 'tile' }, tone: 'tonal' };
}

// the spare images (what no picture card took), as picture cards for the card parts that sit on art: Contradictions and
// Thin notes take theirs first, the project covers get what is left (the number taken is `getTakenArt` of the rows)
function getSpareArt(pool: ArtImage[]): SlotCard[] {
  return pool.map((pic) => ({ id: 'art:' + pic.path, type: 'picture', kind: 'picture', pic }));
}

const isSpareArtPart = (part: Part): boolean =>
  part.source.kind === 'card' && part.source.cardId.startsWith('art:');

// the spare images the rows took: the cards on art, and the picture slots that had no picture card left
const getTakenArt = (rows: Row[]): number =>
  rows.reduce((sum, row) => sum + row.parts.filter((part) => part.art || isSpareArtPart(part)).length, 0);

// The picture cards the planner made (before the layout was known) that no slot drew: a hidden card's picture. Their
// images go back to the spare art, so a visible slot gets them.
function getUnusedPictures(cards: SlotCard[], rows: Row[]): SlotCard[] {
  const drawn = new Set<string>();
  for (const row of rows)
    for (const part of row.parts) if (part.source.kind === 'card') drawn.add(part.source.cardId);
  return cards.filter((card) => card.id.startsWith('pic:') && card.pic && !drawn.has(card.id));
}

// The input with the unused picture cards taken out and their images added after the spare art, so a slot that has
// no picture card can have them; the same input when every picture card was drawn.
function getFreedArt(input: SlotInput, rows: Row[]): SlotInput {
  const unused = getUnusedPictures(input.cards, rows);
  if (!unused.length) return input;
  const gone = new Set(unused.map((card) => card.id)),
    cards = input.cards.filter((card) => !gone.has(card.id));
  return { ...input, cards, art: (input.art ?? []).concat(getSpareArt(unused.map((card) => card.pic as ArtImage))) };
}

function getCardSource(card: SlotCard | undefined): Source {
  return { kind: 'card', cardId: card ? card.id : '' };
}

function getSortedCards(input: SlotInput): Sorted {
  const cards = input.cards.filter((card) => !isPicture(card)),
    pics = input.cards.filter(isPicture),
    used = new Set<string>();
  const take = (type: string): SlotCard | undefined => {
    const found = cards.find((card) => card.type === type && !used.has(card.id));
    if (found) used.add(found.id);
    return found;
  };
  const hasWordInInspiration = pics.length > 0 || cards.some((card) => card.type === 'quote');
  // (two word cards: the board has one in Learn and the word of the day in Inspiration)
  const hasTwoWords = cards.filter((card) => card.type === 'word').length > 1;
  return { cards, pics, used, take, hasWordInInspiration, hasTwoWords };
}

if (typeof module !== 'undefined')
  module.exports = {
    getBottomOf,
    getCardSource,
    getPictureSource,
    getSortedCards,
    getSpareArt,
    getFreedArt,
    getTakenArt,
    getUnusedPictures,
    pack,
    shift
  };
