// caps: none
// Tapestry (view): Home, Look 2: where a card's ⚙ sits, by the card's shape (user, 2026-11-07: "maybe the gear
// placement can be dependent on card type"), and which cards get one. Pure. The old fixed top-right spot was cut away
// on circles, big curves, bites and the L (whose top right is a neighbour's), so it showed on plain cards only.
// Tested in Node: tapestry/test/home/home-card-art-spot.test.js.

/** The ⚙'s size and its gap to the card's edge, in px (home-look.css draws it at this size). */
const BUTTON = 28;
const EDGE = 10;
/** A box of side BUTTON sits inside a corner of radius r when it is r * (1 - 1/√2) in, plus a hair. */
const CORNER_IN = 1 - Math.SQRT1_2;
const CORNER_HAIR = 4;
/** How far down a circle's top the ⚙ sits (inside the circle, clear of its edge). */
const CIRCLE_TOP = 18;
/** The L's top arm ends at this share of its width (look-shapes.ts getLPath: 260 of the board's 620). */
const L_ARM = 260;
const L_BOARD = 620;
const L_STEP = L_ARM / L_BOARD;
const HALF = 2;

type Box = { x: number; y: number; w: number; h: number };
type Shape = { w: number; h: number; r?: number[]; clip?: string; bite?: { x: number; y: number; r: number } };
type Spot = { x: number; y: number };

const getInset = (radius: number): number => Math.max(EDGE, Math.ceil(radius * CORNER_IN) + CORNER_HAIR);

// The spots to try, best first, for this shape. The ⋯ goes on the right when it can (user, 2026-11-08): a circle at
// its right middle, every other card at its top right then bottom right, and only then the left corners (top, bottom),
// each far enough in for its own curve. The L's top right is a neighbour's, so it starts at the right end of its arm.
function getSpots(shape: Shape): Spot[] {
  const { w, h } = shape,
    [topLeft, , , bottomLeft] = shape.r ?? [0, 0, 0, 0];
  const right = getRightSpots(shape);
  if (right.length === 1) return right; // (a circle)
  const left = [
    { x: getInset(topLeft), y: getInset(topLeft) },
    { x: getInset(bottomLeft), y: h - getInset(bottomLeft) - BUTTON }
  ];
  if (shape.clip === 'l') return [{ x: Math.round(w * L_STEP) - EDGE - BUTTON, y: EDGE }, right[1], ...left];
  return [...right, ...left];
}

// The right side only (the phone, where the ⋯ always stays on the right): a circle at its right middle, every other
// card at its top right, then bottom right (the L too: on a phone it is one column, nothing sits in its cut).
function getRightSpots(shape: Shape): Spot[] {
  const { w, h } = shape,
    [topLeft, topRight, bottomRight, bottomLeft] = shape.r ?? [0, 0, 0, 0];
  if (Math.min(topLeft, topRight, bottomRight, bottomLeft) >= Math.min(w, h) / HALF - 1)
    return [{ x: w - CIRCLE_TOP - BUTTON, y: Math.round(h / HALF - BUTTON / HALF) }];
  return [
    { x: w - getInset(topRight) - BUTTON, y: getInset(topRight) },
    { x: w - getInset(bottomRight) - BUTTON, y: h - getInset(bottomRight) - BUTTON }
  ];
}

const isClearOfBite = (spot: Spot, bite?: Shape['bite']): boolean =>
  !bite || Math.hypot(spot.x + BUTTON / HALF - bite.x, spot.y + BUTTON / HALF - bite.y) > bite.r + BUTTON;

const isClearOf = (spot: Spot, box: Box): boolean =>
  spot.x + BUTTON <= box.x || spot.x >= box.x + box.w || spot.y + BUTTON <= box.y || spot.y >= box.y + box.h;

/** @param shape the slot's size, corner radii, clip and bite @param blocked the neighbours over it, in its own px
 *  @returns the ⚙'s top-left in the slot: the first spot inside the shape that nothing covers, else the first */
function getArtButtonSpot(shape: Shape, blocked: Box[] = [], { isRightOnly = false } = {}): Spot {
  const spots = isRightOnly ? getRightSpots(shape) : getSpots(shape);
  return (
    spots.find((spot) => isClearOfBite(spot, shape.bite) && blocked.every((box) => isClearOf(spot, box))) ?? spots[0]
  );
}

/** A card has a ⚙ when it shows a picture or a glyph, or has a saved choice (so "No glyph" can be undone). */
function hasCardArt(card: { hasPicture?: boolean; symbol?: string; entry?: Record<string, unknown> }): boolean {
  return !!(card.hasPicture || card.symbol || (card.entry && Object.keys(card.entry).length));
}

if (typeof module !== 'undefined') module.exports = { getArtButtonSpot, hasCardArt, BUTTON };
