// caps: none
// Tapestry (art): the dotted outline of the "Add more projects" card, drawn as one svg path that follows the card's own
// corners. css cannot do it: a dotted border cannot be spaced wider, and tiled dot rows ignore the curves. The path is
// a rounded box (the four corner radii the card wears, read by the caller from the card itself, so the dots always
// follow the same curve as the neighbouring covers); round dots sit a whole number of steps apart all the way round,
// so no dot is clipped or crowded at a corner or at the seam. Pure: no DOM.
// Tested in Node: tapestry/test/art/look-dot-outline.test.js.

/** The dot's width, px: the stroke of the path. */
const DOT_SIZE = 2;
/** The wanted distance from one dot's centre to the next, px; the real step is the nearest that fits a whole number. */
const DOT_GAP = 10;
/** A dash this short with a round cap is a round dot (a zero dash is dropped by some engines). */
const DOT_DASH = 0.01;
const HALF = 2;
const QUARTER_TURN = Math.PI / HALF;
const FIXED = 3;

type Corners = [number, number, number, number]; // upper left, upper right, lower right, lower left (CSS order)

const getFixed = (value: number): string => String(+value.toFixed(FIXED));

/** CSS shrinks every corner by the same factor when two neighbouring ones would not fit their side. */
function getFitted(width: number, height: number, corners: Corners): Corners {
  const [upperLeft, upperRight, lowerRight, lowerLeft] = corners;
  const fits = [
    width / (upperLeft + upperRight),
    height / (upperRight + lowerRight),
    width / (lowerRight + lowerLeft),
    height / (lowerLeft + upperLeft)
  ].filter(Number.isFinite);
  const factor = Math.min(1, ...fits);
  return corners.map((corner) => corner * factor) as Corners;
}

/** One quarter-circle arc (clockwise) of a corner, to the point (endX, endY). */
const getArc = (radius: number, endX: number, endY: number): string =>
  `A${getFixed(radius)} ${getFixed(radius)} 0 0 1 ${getFixed(endX)} ${getFixed(endY)}`;

/**
 * @param width the card's whole width, px
 * @param height the card's whole height, px
 * @param corners the card's four corner radii (px), as it wears them
 * @returns the closed path (dots sit on its middle, the half stroke in from the card's edge), its length, and the
 *   dots: how many, and the step between two
 */
function getDotOutline(width: number, height: number, corners: Corners) {
  const inset = DOT_SIZE / HALF;
  const [upperLeft, upperRight, lowerRight, lowerLeft] = getFitted(width, height, corners).map((corner) =>
    Math.max(0, corner - inset)
  );
  const left = inset,
    top = inset,
    right = width - inset,
    bottom = height - inset;
  const path = [
    `M${getFixed(left + upperLeft)} ${getFixed(top)}`,
    `H${getFixed(right - upperRight)}`,
    getArc(upperRight, right, top + upperRight),
    `V${getFixed(bottom - lowerRight)}`,
    getArc(lowerRight, right - lowerRight, bottom),
    `H${getFixed(left + lowerLeft)}`,
    getArc(lowerLeft, left, bottom - lowerLeft),
    `V${getFixed(top + upperLeft)}`,
    getArc(upperLeft, left + upperLeft, top),
    'Z'
  ].join('');
  const radii = upperLeft + upperRight + lowerRight + lowerLeft;
  const length = HALF * (right - left + (bottom - top)) - HALF * radii + QUARTER_TURN * radii;
  const count = Math.max(1, Math.round(length / DOT_GAP));
  return { path, length, count, step: length / count };
}

/** @returns a whole svg of the dotted outline for a card of this size and corners, in `currentColor` */
function drawDotOutline(width: number, height: number, corners: Corners): string {
  const outline = getDotOutline(width, height, corners);
  const dash = `${DOT_DASH} ${getFixed(outline.step - DOT_DASH)}`;
  return (
    `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"` +
    ` style="fill: none; stroke: currentColor; stroke-width: ${DOT_SIZE}; stroke-linecap: round"` +
    `><path d="${outline.path}" stroke-dasharray="${dash}"/></svg>`
  );
}

if (typeof module !== 'undefined') module.exports = { DOT_GAP, DOT_SIZE, drawDotOutline, getDotOutline };
