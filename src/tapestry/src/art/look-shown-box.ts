// caps: none
// Tapestry (art): the box of a part that shows once its bite is cut. A bite (a circle with its gutter) is where another
// part sits in this one (Personal's porthole: the person circle in the Capture card); the Home box check measures what
// shows of the card as its box less what the other part covers, which is the circle's own square (rules/numbers.md: the
// shown box, dev/tools/home-box-check-page-tools.js shownBoxOf). A symbol-only tile centres its line art on this box,
// not on the whole part box. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/art/look-shown-box.test.js.
const { LOOK_GUTTER } = require('./look-tokens.ts');

type Box = { w: number; h: number };
type Bite = { x: number; y: number; r: number };
type Rect = { x: number; y: number; w: number; h: number };
const HALF = 2;

/** The strips of the box (0,0,w,h) left outside the square [left,right] x [top,bottom] (those with some size). */
function getStrips(box: Box, hole: { left: number; right: number; top: number; bottom: number }): Rect[] {
  const strips: Rect[] = [
    { x: 0, y: 0, w: Math.min(hole.left, box.w), h: box.h },
    { x: Math.max(hole.right, 0), y: 0, w: box.w - Math.max(hole.right, 0), h: box.h },
    { x: 0, y: 0, w: box.w, h: Math.min(hole.top, box.h) },
    { x: 0, y: Math.max(hole.bottom, 0), w: box.w, h: box.h - Math.max(hole.bottom, 0) }
  ];
  return strips.filter((strip) => strip.w > 0 && strip.h > 0);
}

/**
 * @param box the part's own size, in px
 * @param bite the circle cut from it (centre in the part's px, radius with its gutter), or none
 * @returns the bounding box (in the part's px) of what shows of the part: its box less the square of the bite's circle
 *  (the circle without its gutter); the whole box with no bite; null when the bite covers it all
 */
function getShownBox(box: Box, bite?: Bite): Rect | null {
  if (!bite) return { x: 0, y: 0, w: box.w, h: box.h };
  const reach = bite.r - LOOK_GUTTER,
    strips = getStrips(box, {
      left: bite.x - reach,
      right: bite.x + reach,
      top: bite.y - reach,
      bottom: bite.y + reach
    });
  if (!strips.length) return null;
  const left = Math.min(...strips.map((strip) => strip.x)),
    top = Math.min(...strips.map((strip) => strip.y)),
    right = Math.max(...strips.map((strip) => strip.x + strip.w)),
    bottom = Math.max(...strips.map((strip) => strip.y + strip.h));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** @returns how far (px, across and down) the middle of what shows is from the middle of the whole box: where to move
 *  art that is centred on the box so it is centred on what shows. 0 with no bite, or when the bite covers it all. */
function getShownOffset(box: Box, bite?: Bite): { x: number; y: number } {
  const shown = getShownBox(box, bite);
  if (!shown) return { x: 0, y: 0 };
  return { x: shown.x + shown.w / HALF - box.w / HALF, y: shown.y + shown.h / HALF - box.h / HALF };
}

if (typeof module !== 'undefined') module.exports = { getShownBox, getShownOffset };
