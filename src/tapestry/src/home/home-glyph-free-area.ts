// caps: none
// Tapestry (pure): Home, the Inspiration word card's glyph (user, 2026-11-24, D19: the words come down to the quote's
// and "its glyph fills the space freed above"). The words sit low in that card, so the label stands alone high up and
// what is freed is one band between the label and the words. The glyph is sized and centred to fill that band: 20 px
// from the label above and from the words below (plus the little the scroll slide moves the art against them), from
// the card's curved corner and from every button, never wider than the card's inner width. The band sets the size:
// there is no cap on growth, so a bigger card never gets a smaller glyph.
// Pure: boxes in, a move and a scale out. Tested in Node: tapestry/test/home/home-glyph-free-area.test.js.
const { getBoxGap, GLYPH_CLEAR, GLYPH_EDGE } = require('./home-glyph-clear.ts');

/** The least the glyph shrinks to (times its drawn size) before the usual search takes over. */
const LEAST_SIZE = 0.35;
/** The size step (px) tried from the biggest down, and the step (px) the glyph is slid sideways to find a fit. */
const SIZE_STEP = 2;
const SLIDE_STEP = 10;
const MOST_SLIDE = 80;
/** The line work slides with the scroll (tp-l2-slide, home-look-motion.css: 8 px either way) while the label stands
 *  still, so the glyph keeps 20 px plus 8 from it; the word rises with the scroll too (tp-l2-rise: 28 px either way),
 *  so the two move 28 - 8 = 20 px against each other and the glyph keeps 20 px plus 20 from the word. Anything else
 *  (a button, the curve) stands still against the art: 20 px plus the 8. */
const ALLOW_ABOVE = 8;
const ALLOW_BELOW = 20;
const CLEARANCE = GLYPH_CLEAR + ALLOW_ABOVE;
/** A point this near (px) the card's own edge counts as on it (the ring's foot touches the line the band keeps). */
const EDGE_TOLERANCE = 1;
/** The ring is tested at this many points round it. */
const RING_POINTS = 16;
const HALF = 2;
const FULL_TURN = Math.PI * HALF;

type Box = { x: number; y: number; w: number; h: number };
type Inside = (x: number, y: number) => boolean;
/** `words`: every block of words and buttons (the glyph keeps 20 px from each); `band`: the free stretch (px down the
 *  card) between two blocks of words, from the foot of the upper one to the top of the lower one. */
type Band = { top: number; bottom: number };
type Look = {
  glyph: Box;
  card: { w: number; h: number };
  words: Box[];
  band: Band;
  isInside?: Inside;
};
type Spot = { dx: number; dy: number; scale: number };

/** @returns the sideways starts to try: the card's middle first, then outward a step at a time */
function getStarts(width: number, room: number): number[] {
  const middle = (room - width) / HALF,
    starts = [middle];
  for (let slide = SLIDE_STEP; slide <= MOST_SLIDE; slide += SLIDE_STEP) starts.push(middle + slide, middle - slide);
  return starts.filter((start) => start >= GLYPH_EDGE && start + width <= room - GLYPH_EDGE);
}

/** True when a ring 20 px wider than the glyph's box lies in the card's shape. A point past the card's straight edges
 *  is left out: the band already keeps the glyph 20 px from them, and only the curved corner is asked for the 20 px. */
function isRingClear(box: Box, look: Pick<Look, 'card' | 'isInside'>): boolean {
  const { card, isInside } = look;
  if (!isInside) return true;
  const radiusX = box.w / HALF + CLEARANCE,
    radiusY = box.h / HALF + CLEARANCE;
  for (let index = 0; index < RING_POINTS; index++) {
    const angle = (index / RING_POINTS) * FULL_TURN,
      pointX = box.x + box.w / HALF + Math.cos(angle) * radiusX,
      pointY = box.y + box.h / HALF + Math.sin(angle) * radiusY;
    const isPastEdge =
      pointX < EDGE_TOLERANCE ||
      pointX > card.w - EDGE_TOLERANCE ||
      pointY < EDGE_TOLERANCE ||
      pointY > card.h - EDGE_TOLERANCE;
    if (!isPastEdge && !isInside(pointX, pointY)) return false;
  }
  return true;
}

/** A block under the band rises with the scroll against the art; every other block stands still against it. */
const isClearOfWords = (box: Box, words: Box[], band: Band): boolean =>
  words.every((word) => {
    const isBelow = word.y >= band.bottom - 1;
    return getBoxGap(box, word) >= GLYPH_CLEAR + (isBelow ? ALLOW_BELOW : ALLOW_ABOVE);
  });

/** @param look the glyph's drawn box, the card's size, the boxes of its words and buttons, the card's shape
 *  @returns how far to move the glyph's centre and by what scale so it fills the band between the words; null when the
 *  band has no room for it at LEAST_SIZE (the usual search then finds it a spot or leaves it out) */
function getFreeAreaSpot(look: Look): Spot | null {
  const { glyph, card } = look,
    top = look.band.top + GLYPH_CLEAR + ALLOW_ABOVE,
    height = look.band.bottom - GLYPH_CLEAR - ALLOW_BELOW - top,
    aspect = glyph.w / glyph.h,
    biggest = Math.min(height, (card.w - GLYPH_EDGE * HALF) / aspect);
  if (height <= 0) return null;
  for (let size = biggest; size >= glyph.h * LEAST_SIZE; size -= SIZE_STEP) {
    const width = size * aspect,
      boxTop = top + (height - size) / HALF;
    for (const boxLeft of getStarts(width, card.w)) {
      const box = { x: boxLeft, y: boxTop, w: width, h: size };
      if (!isClearOfWords(box, look.words, look.band) || !isRingClear(box, look)) continue;
      return {
        dx: boxLeft + width / HALF - (glyph.x + glyph.w / HALF),
        dy: boxTop + size / HALF - (glyph.y + glyph.h / HALF),
        scale: size / glyph.h
      };
    }
  }
  return null;
}

if (typeof module !== 'undefined') module.exports = { getFreeAreaSpot, ALLOW_ABOVE, ALLOW_BELOW, LEAST_SIZE };
