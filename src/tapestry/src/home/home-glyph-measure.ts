// caps: none
// Tapestry (view): Home, Look 2: what the clear pass reads off a drawn part for its glyph, in the part's own px (the
// part's enter animation may scale it: `scale` takes that back out).
//   getGlyphBox(glyph, frame) -> the box of the glyph's drawn lines, null when it draws none
//   getHeaderBottom(part, frame) -> where the header row (kind label and date) ends, 0 with none
// Each shape is read where it rests, without the glyph's slow motion (home-glyph-rest-rect.ts).
// Run in the page (Obsidian): no Node test; the pure choice of the move is home-glyph-place.ts.

const { getRestShapeRect } = require('./home-glyph-rest-rect.ts');

type Box = { x: number; y: number; w: number; h: number };
type Frame = { frame: DOMRect; scale: number };

/** The box of a glyph's drawn lines in its part's px, or null when it draws none. */
function getGlyphBox(glyph: HTMLElement, { frame, scale }: Frame): Box | null {
  const shapes = Array.from(glyph.querySelectorAll('path, circle, ellipse, line, polyline, polygon, rect'))
    .map((shape) => getRestShapeRect(shape as SVGGraphicsElement))
    .filter((rect) => rect.width || rect.height);
  if (!shapes.length) return null;
  const left = Math.min(...shapes.map((rect) => rect.left)),
    top = Math.min(...shapes.map((rect) => rect.top));
  return {
    x: (left - frame.left) / scale,
    y: (top - frame.top) / scale,
    w: (Math.max(...shapes.map((rect) => rect.right)) - left) / scale,
    h: (Math.max(...shapes.map((rect) => rect.bottom)) - top) / scale
  };
}

/** Where a part's header row (its kind label and date) ends, in the part's px; 0 when it has none. */
function getHeaderBottom(part: HTMLElement, { frame, scale }: Frame): number {
  const head = part.querySelector('.wh-ph-post-head, .wh-card-head');
  return head ? (head.getBoundingClientRect().bottom - frame.top) / scale : 0;
}

if (typeof module !== 'undefined') module.exports = { getGlyphBox, getHeaderBottom };
