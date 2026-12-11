// caps: none
// Tapestry (view): Home, Look 2: where a glyph's drawn shape rests, for the measure that clears glyphs from words.
//   getQuadBounds(box, matrix) -> the bounds, in screen px, of a box's four corners mapped through a matrix
//   getRestShapeRect(shape) -> the shape's screen rect with the glyph's slow motion left out
// The glyph's slow motion (home-glyph-motion.css) animates the transform of the parts under the svg's `g`. A running
// css animation cannot be held from css without !important and must not be stopped (stopping restarts it at 0), so
// the measure reads each shape where it rests by leaving those parts' transforms out: the matrix of the outermost
// such part's parent maps the shape's own box. Pure apart from the element reads; tested in Node with stand-ins.

type Box = { x: number; y: number; width: number; height: number };
type Matrix = { a: number; b: number; c: number; d: number; e: number; f: number };
type Bounds = { left: number; top: number; right: number; bottom: number; width: number; height: number };

/** The bounds of a box's four corners mapped through a matrix (x' = a*x + c*y + e, y' = b*x + d*y + f). */
function getQuadBounds(box: Box, matrix: Matrix): Bounds {
  const { a, b, c, d, e, f } = matrix;
  const { x: boxLeft, y: boxTop, width: boxWidth, height: boxHeight } = box;
  const corners = [
    { across: boxLeft, down: boxTop },
    { across: boxLeft + boxWidth, down: boxTop },
    { across: boxLeft, down: boxTop + boxHeight },
    { across: boxLeft + boxWidth, down: boxTop + boxHeight }
  ];
  const acrossList = corners.map((corner) => a * corner.across + c * corner.down + e),
    downList = corners.map((corner) => b * corner.across + d * corner.down + f);
  const left = Math.min(...acrossList),
    top = Math.min(...downList),
    right = Math.max(...acrossList),
    bottom = Math.max(...downList);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

/** The screen rect of a shape where it rests: its box through the matrix of the first ancestor outside the animated
 * parts; the shape's own rect when the browser gives no matrix. */
function getRestShapeRect(shape: SVGGraphicsElement): Bounds | DOMRect {
  let outer: Element = shape;
  while (outer.parentElement && outer.parentElement.tagName === 'g') outer = outer.parentElement;
  const matrix = (outer as SVGGraphicsElement).getScreenCTM();
  if (!matrix) return shape.getBoundingClientRect();
  return getQuadBounds(shape.getBBox(), matrix);
}

if (typeof module !== 'undefined') module.exports = { getQuadBounds, getRestShapeRect };
