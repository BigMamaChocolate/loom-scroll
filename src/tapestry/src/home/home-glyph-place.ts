// caps: none
// Tapestry (pure): Home, Look 2: which move puts a card's automatic glyph where it belongs (the choice between the
// centred spot and the nearest clear one). The phone's cards, a roomy desktop card and Contradictions centre the glyph
// in the empty area above the words; the rest keep the nearest clear spot (home-glyph-clear.ts). Pure: boxes in, a move
// out. Tested in Node: tapestry/test/home/home-glyph-place.test.js.
const { getGlyphMove, getCentredMove } = require('./home-glyph-clear.ts');

const HALF = 2;

type Box = { x: number; y: number; w: number; h: number };
type Move = { dx: number; dy: number };
type Notch = { clip?: string; notchX?: number; notchY?: number };
type PlaceLook = {
  look: { glyph: Box; card: { w: number; h: number }; words: Box[]; isInside?: (x: number, y: number) => boolean };
  /** where the header row (kind label) ends, 0 with none */
  headerBottom: number;
  isCentred: boolean;
  isPhone: boolean;
  /** the part: its id, and its L facts (clip, where its notch starts across and ends down) */
  part: Notch & { id?: string };
};

/** The span across an L-shaped card's top arm (left of its notch, where the next card stands); none for any other card
 *  (the glyph is centred across the card). */
function getArmArea(notch: Notch): { left: number; right: number } | undefined {
  const { clip, notchX } = notch;
  return clip === 'l' && notchX ? { left: 0, right: notchX } : undefined;
}

/** A header that ends in the lower half of the card sits with the words at the foot (Contradictions), so no empty
 *  area lies under it: the free area then runs from the card's top. */
const getTopHeader = (headerBottom: number, cardH: number): number => (headerBottom > cardH / HALF ? 0 : headerBottom);

/** @returns the move for the glyph: centred in the free area above the words (across the L's arm on Contradictions)
 *  where the card centres its glyph, else the nearest clear spot; null leaves the glyph out. Contradictions in a band
 *  too short to centre its twin takes the nearest clear spot, never left out for it. */
function getGlyphPlaceMove({ look, headerBottom, isCentred, isPhone, part }: PlaceLook): Move | null {
  if (!isCentred) return getGlyphMove(look);
  const centred = getCentredMove({
    ...look,
    headerBottom: isPhone ? headerBottom : getTopHeader(headerBottom, look.card.h),
    area: isPhone ? undefined : getArmArea(part)
  });
  return centred || (!isPhone && part.id === 'contra' ? getGlyphMove(look) : null);
}

if (typeof module !== 'undefined') module.exports = { getGlyphPlaceMove, getArmArea };
