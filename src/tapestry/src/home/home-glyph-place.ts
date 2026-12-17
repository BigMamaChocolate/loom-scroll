// caps: none
// Tapestry (pure): Home, Look 2: which move puts a card's automatic glyph where it belongs (the choice between the
// centred spot and the nearest clear one). The phone's cards, a roomy desktop card and Contradictions centre the glyph
// in the empty area above the words; the rest keep the nearest clear spot (home-glyph-clear.ts). Pure: boxes in, a move
// out. Tested in Node: tapestry/test/home/home-glyph-place.test.js.
const { getGlyphMove, getCentredMove, getRecentredMove } = require('./home-glyph-clear.ts');

const HALF = 2;

type Box = { x: number; y: number; w: number; h: number };
type Move = { dx: number; dy: number };
type Hole = { x: number; y: number; r: number };
type Notch = { clip?: string; notchX?: number; notchY?: number; bite?: Hole; motif?: { holes?: Hole[] } };
type PlaceLook = {
  look: { glyph: Box; card: { w: number; h: number }; words: Box[]; isInside?: (x: number, y: number) => boolean };
  /** where the header row (kind label) ends, 0 with none */
  headerBottom: number;
  isCentred: boolean;
  isPhone: boolean;
  /** true for a tile: its glyph is centred on its shown box by the art itself (art/look-shown-box.ts), not here */
  isTile?: boolean;
  /** the part: its id, and its L facts (clip, where its notch starts across and ends down) */
  part: Notch & { id?: string };
};

/** The span across an L-shaped card's top arm (left of its notch, where the next card stands); none for any other card
 *  (the glyph is centred across the card). */
function getArmArea(notch: Notch): { left: number; right: number } | undefined {
  const { clip, notchX } = notch;
  return clip === 'l' && notchX ? { left: 0, right: notchX } : undefined;
}

/** True when a neighbour bites into the card: its own bite, or a circle cut from its motif (a card with a tail under
 *  the card beside it). Its glyph is centred on what shows of it, not on its whole box. */
const isBitten = (part: Notch): boolean => !!part.bite || !!part.motif?.holes?.length;

/** A header that ends in the lower half of the card sits with the words at the foot (Contradictions), so no empty
 *  area lies under it: the free area then runs from the card's top. */
const getTopHeader = (headerBottom: number, cardH: number): number => (headerBottom > cardH / HALF ? 0 : headerBottom);

/** @returns the move for the glyph: centred in the free area above the words (across the L's arm on Contradictions)
 *  where the card centres its glyph, else the nearest clear spot; null leaves the glyph out. Contradictions in a band
 *  too short to centre its twin takes the nearest clear spot, never left out for it. */
function getGlyphPlaceMove({ look, headerBottom, isCentred, isPhone, isTile, part }: PlaceLook): Move | null {
  if (!isCentred) {
    const move = getGlyphMove(look);
    return !isPhone && !isTile && isBitten(part) ? getRecentredMove(look, move) : move;
  }
  const centred = getCentredMove({
    ...look,
    headerBottom: isPhone ? headerBottom : getTopHeader(headerBottom, look.card.h),
    area: isPhone ? undefined : getArmArea(part),
    isOnShown: !isPhone && isBitten(part)
  });
  return centred || (!isPhone && part.id === 'contra' ? getGlyphMove(look) : null);
}

if (typeof module !== 'undefined') module.exports = { getGlyphPlaceMove, getArmArea, isBitten };
