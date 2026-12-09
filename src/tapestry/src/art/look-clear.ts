// caps: none
// Tapestry (art): Look 2 curve clearance. Every curve of a card (its corners, a clip curve, a bite) keeps a margin that
// words and buttons never cross; and cards whose feet are on one line put their button lines on one line. Pure: no
// DOM. The view (home-look-clear.ts) measures the real boxes and the real shape and applies what this returns.
// Tested in Node: tapestry/test/art/look-clear.test.js.

/** How far (px) words and buttons keep from any curve of their card. */
const CURVE_MARGIN = 16;
/** The step (px) a block is moved in by while looking for a clear place. */
const SHIFT_STEP = 2;
/** The sample spacing (px) along the edge of a block's margin. */
const SAMPLE_STEP = 4;
/** By default a block may move in by at most this share of its card's width. */
const CAP_SHARE = 0.4;
/** Feet within this many px are one foot. */
const FOOT_SLACK = 2;
/** Two: a half, and the square of a corner's ellipse. */
const HALF = 2;
const SQUARE = 2;

type Corner = { rx: number; ry: number };
type Bite = { x: number; y: number; r: number };
/** A card's shape: its box, its four corners (top-left, top-right, bottom-right, bottom-left) and its holes. */
type Shape = { w: number; h: number; corners: Corner[]; bites: Bite[] };
type Box = { x: number; y: number; w: number; h: number };
type ClearShift = { left: number; right: number; isTight: boolean };

/** Which way is out from each corner's centre: top-left, top-right, bottom-right, bottom-left. */
const CORNER_OUT = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1]
];

// past one corner's ellipse: the point is beyond the corner's centre on both axes and outside the curve
function isPastCorner(shape: Shape, index: number, point: { x: number; y: number }): boolean {
  const corner = shape.corners[index],
    [outX, outY] = CORNER_OUT[index];
  if (!corner.rx || !corner.ry) return false;
  const centreX = outX < 0 ? corner.rx : shape.w - corner.rx,
    centreY = outY < 0 ? corner.ry : shape.h - corner.ry,
    across = (point.x - centreX) * outX,
    down = (point.y - centreY) * outY;
  return across > 0 && down > 0 && (across / corner.rx) ** SQUARE + (down / corner.ry) ** SQUARE > 1;
}

/** Whether a point is inside a rounded box with (possibly elliptical) corners and no bites taken out of it. */
function isInsideShape(shape: Shape, pointX: number, pointY: number): boolean {
  if (pointX < 0 || pointY < 0 || pointX > shape.w || pointY > shape.h) return false;
  if (CORNER_OUT.some((_, index) => isPastCorner(shape, index, { x: pointX, y: pointY }))) return false;
  return !shape.bites.some((bite) => Math.hypot(pointX - bite.x, pointY - bite.y) < bite.r);
}

// the points round a box grown by the margin
function getRing(box: Box, margin: number): Array<[number, number]> {
  const left = box.x - margin,
    top = box.y - margin,
    right = box.x + box.w + margin,
    bottom = box.y + box.h + margin,
    points: Array<[number, number]> = [];
  for (let pointX = left; pointX < right; pointX += SAMPLE_STEP) points.push([pointX, top], [pointX, bottom]);
  for (let pointY = top; pointY < bottom; pointY += SAMPLE_STEP) points.push([left, pointY], [right, pointY]);
  points.push([right, top], [right, bottom]);
  return points;
}

const getMisses = (boxes: Box[], isInside: (x: number, y: number) => boolean, margin: number) =>
  boxes.flatMap((box) => getRing(box, margin)).filter(([pointX, pointY]) => !isInside(pointX, pointY));

// the boxes once the block is moved in by `left` and `right` (its lines rewrap inside what was its widest line, or
// inside its lane when that is wider: a short line in a wide block is only squeezed once the lane is narrower than it)
function getMoved(
  boxes: Box[],
  { left, right, laneRight = 0 }: { left: number; right: number; laneRight?: number }
): Box[] {
  const from = Math.min(...boxes.map((box) => box.x)),
    farEnd = Math.max(laneRight, ...boxes.map((box) => box.x + box.w));
  return boxes.map((box) => {
    const start = Math.max(box.x + left, from + left),
      end = Math.min(box.x + box.w + left, farEnd - right);
    return { x: Math.min(start, end), y: box.y, w: Math.max(0, end - start), h: box.h };
  });
}

type ShiftOptions = { width: number; margin?: number; cap?: number; laneRight?: number; isShifted?: boolean };

type Inside = (x: number, y: number) => boolean;

/** Whether the top and bottom corners of a block's box, at `edge` (the lane's right edge plus the margin), are on the
 *  card. */
function isLaneOnCard(boxes: Box[], isInside: Inside, edge: number): boolean {
  const top = Math.min(...boxes.map((box) => box.y)),
    bottom = Math.max(...boxes.map((box) => box.y + box.h));
  return [top, bottom].every((corner) => isInside(edge, corner));
}

/** The sides of a block its misses lie on, by the block's own middle (no misses: the right, its lane's edge). */
function getMissSides(boxes: Box[], misses: Array<[number, number]>): { isLeft: boolean; isRight: boolean } {
  const first = Math.min(...boxes.map((box) => box.x)),
    middle = (first + Math.max(...boxes.map((box) => box.x + box.w))) / HALF;
  return {
    isLeft: misses.some(([pointX]) => pointX < middle),
    isRight: !misses.length || misses.some(([pointX]) => pointX >= middle)
  };
}

type Search = {
  margin: number;
  laneRight: number;
  cap: number;
  isLaneClear: (right: number) => boolean;
  sides: { isLeft: boolean; isRight: boolean };
};

/** The first shift (up to the cap) that clears the block's words and its lane's corners; failing that the first that
 *  clears its words; null when none does. */
function searchShift(boxes: Box[], isInside: Inside, search: Search): ClearShift | null {
  let wordsOnly: ClearShift | null = null;
  for (let step = SHIFT_STEP; step <= search.cap; step += SHIFT_STEP) {
    const left = search.sides.isLeft ? step : 0,
      right = search.sides.isRight ? step : 0,
      moved = getMoved(boxes, { left, right, laneRight: search.laneRight });
    if (getMisses(moved, isInside, search.margin).length) continue;
    if (search.isLaneClear(right)) return { left, right, isTight: false };
    wordsOnly = wordsOnly || { left, right, isTight: false };
  }
  return wordsOnly;
}

/**
 * How far one block (a title, a line of buttons) must move in from the left and from the right so every one of its
 * boxes keeps `margin` from every edge of its card. A block that cannot be cleared by moving sideways within `cap` (a
 * bite under the middle of a line, say) is flagged and left where it is. A curve is on the block's left or right by
 * the BLOCK's own middle, not the card's: a label that runs into a notch left of the card's middle moves in from its
 * right (the card's middle sent it in from the left, towards the notch, and the label ended up pinched against it).
 */
function getClearShift(boxes: Box[], isInside: Inside, options: ShiftOptions): ClearShift {
  const margin = options.margin ?? CURVE_MARGIN,
    laneRight = options.laneRight ?? 0,
    misses = boxes.length ? getMisses(boxes, isInside, margin) : [],
    // (a block that already moved in keeps its whole box on the drawn card: the box's right corners, at the lane's
    // edge, are cleared too where they can be; failing that the first shift that clears its words stands)
    isLaneClear = (right: number) =>
      !options.isShifted || !laneRight || isLaneOnCard(boxes, isInside, laneRight - right + margin);
  if (!boxes.length || (!misses.length && isLaneClear(0))) return { left: 0, right: 0, isTight: false };
  // (the lane's free room beyond the widest line is room the right shift may use before it squeezes a word)
  const roomPast = Math.max(0, laneRight - Math.max(...boxes.map((box) => box.x + box.w))),
    cap = options.cap ?? options.width * CAP_SHARE + roomPast,
    found = searchShift(boxes, isInside, { margin, laneRight, cap, isLaneClear, sides: getMissSides(boxes, misses) });
  return found || { left: 0, right: 0, isTight: !!misses.length };
}

/**
 * How far (px, in steps of SHIFT_STEP) a card's words must stand lower so every box keeps `margin` from every curve of
 * its card where it is now (its own left and right edges: nothing moves in). Words stand below the curve rather than
 * pushed in from it, so label, title and text keep one left edge. 0 when they are clear already; null when no drop up
 * to `cap` (the room under the words) clears them.
 */
function getClearDrop(boxes: Box[], isInside: Inside, options: { cap: number; margin?: number }): number | null {
  const margin = options.margin ?? CURVE_MARGIN;
  for (let drop = 0; drop <= options.cap; drop += SHIFT_STEP) {
    const lowered = boxes.map((box) => ({ ...box, y: box.y + drop }));
    if (!getMisses(lowered, isInside, margin).length) return drop;
  }
  return null;
}

/** Cards that end on one line (`bottom` in row px), grouped by index. */
function getFootGroups(feet: Array<{ bottom: number }>): number[][] {
  const groups: number[][] = [];
  feet.forEach((foot, index) => {
    const group = groups.find((members) => Math.abs(feet[members[0]].bottom - foot.bottom) <= FOOT_SLACK);
    if (group) group.push(index);
    else groups.push([index]);
  });
  return groups;
}

type Foot = { bottom: number; gap: number; room: number; isRound: boolean };

/**
 * Buttons of side-by-side cards share one line by feet: the extra px under each card's button line so the cards of one
 * row that end on one line share one button line. Each foot has its natural `gap` under the line and the `room`
 * between its words and the line. The line is the deepest natural gap of the group, or less where a card has no room
 * to reach it (it stops short of its words). A round card keeps its own line and does not set the line.
 */
function getFootLifts(feet: Foot[]): number[] {
  const lifts = feet.map(() => 0),
    flat = feet.map((foot, index) => ({ foot, index })).filter(({ foot }) => !foot.isRound);
  for (const group of getFootGroups(flat.map(({ foot }) => foot))) {
    const members = group.map((position) => flat[position]),
      line = Math.min(
        Math.max(...members.map(({ foot }) => foot.gap)),
        ...members.map(({ foot }) => foot.gap + foot.room)
      );
    for (const { foot, index } of members) lifts[index] = Math.max(0, Math.round(line - foot.gap));
  }
  return lifts;
}

/** A row button keeps this far (px) from the card's foot, and from every curve and big rounded corner. */
const BUTTON_UNDER = 30;
const BUTTON_CURVE = 20;
const EDGE_SLACK = 1;

type CardFacts = { w: number; h: number; inset: { left: number; right: number } };

/**
 * The hide rule: the indexes of the row buttons (boxes in the card's px) that cannot keep their clearances once
 * placed: the card's inset from each side, BUTTON_UNDER from the foot, BUTTON_CURVE from every curve (the card's real
 * shape, `isInside`). They leave the row and wait in the "..." list.
 */
function getButtonsToHide(boxes: Box[], card: CardFacts, isInside: (x: number, y: number) => boolean): number[] {
  return boxes
    .map((box, index) => {
      return isCrowded(box, card) || getMisses([box], isInside, BUTTON_CURVE).length ? index : -1;
    })
    .filter((index) => index >= 0);
}

/** Past the card's side inset, under BUTTON_UNDER from the foot, or too narrow for its own label (`need`, clipped). */
function isCrowded(box: Box & { need?: number }, card: CardFacts): boolean {
  const isSide = box.x < card.inset.left - EDGE_SLACK || box.x + box.w > card.w - card.inset.right + EDGE_SLACK,
    isLow = card.h - (box.y + box.h) < BUTTON_UNDER - EDGE_SLACK;
  return isSide || isLow || (box.need ?? 0) > box.w + EDGE_SLACK;
}

/**
 * Words and buttons keep 20 px clear of curves: which end of its row a lone "..." sits at. The right end (the card's
 * inset) unless a curve keeps it from BUTTON_CURVE clear there; then the left end when that is clear. `right` and
 * `left` are its boxes at each end. */
function getMoreSide(
  { right, left }: { right: Box; left: Box },
  isInside: (x: number, y: number) => boolean,
  card: { w: number; h: number }
): 'left' | 'right' {
  const isClear = (box: Box) => getMisses([box], isInside, BUTTON_CURVE).length === 0,
    isBigBottomLeft = !isInside(BUTTON_CURVE, card.h - BUTTON_CURVE),
    isBigBottomRight = !isInside(card.w - BUTTON_CURVE, card.h - BUTTON_CURVE);
  if (isBigBottomLeft) return 'right';
  return (isBigBottomRight || !isClear(right)) && isClear(left) ? 'left' : 'right';
}

/** The padding under a card's button line: at least BUTTON_UNDER, so the line keeps that far from the foot. */
function getFootPadding(current: number): number {
  return Math.max(current, BUTTON_UNDER);
}

if (typeof module !== 'undefined')
  module.exports = {
    getFootPadding,
    getMoreSide,
    CURVE_MARGIN,
    isInsideShape,
    getClearShift,
    getClearDrop,
    getFootGroups,
    getFootLifts,
    getMisses,
    getButtonsToHide
  };
