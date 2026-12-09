// caps: none
// Tapestry (view): Work Home, Look 2: the line drawings that go in a slot's holders: the Thin notes card's art and the
// lead picture's hairline frame, as svg text for the size the slot is placed at. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/home/home-look-svg.test.js.
const { getFramePath } = require('../art/look-shapes.ts');
const { drawSpark } = require('../art/look-parts.ts');
const { drawThinLookLines } = require('../art/look-symbols.ts');
const { GUESS_ART } = require('../art/art-line.ts');

type Size = { w: number; h: number };

/** A Thin notes card smaller than this (shorter side) cannot hold its words inside the scalloped ring (the board's is
 *  540), so it is drawn without the ring: line art never crosses text. */
const THIN_RING_MIN = 486;
const THIN_BOX = 540;
const ORBIT_BOX = 220; // (the Best guess drawing's own square, art-line.ts)
// the circle's copy only: the inner ring grows from r 50 to 65, so the gap to the outer ring (r 80) is 15, half of 30
const INNER_RING = 'r="50"';
const CIRCLE_INNER_RADIUS = 65;
// the star on the frame's top edge: the Feed board's numbers (design-pack/look2/make-look.js)
const FRAME_STAR = { top: 16, size: 12 };
// the orbit dots' flash: each dot (GUESS_ART's two circles) sits in its own <g> with a spark of the clock's shape
// (drawSpark) centred on it, hidden (opacity 0) until home-glyph-motion.css flashes it in place of the dot
const ORBIT_DOT_SPARK = 9;
type DotAt = { across: number; down: number };
const ORBIT_DOTS: DotAt[] = [
  { across: 110, down: 30 },
  { across: 30, down: 110 }
];
// (the dots sit on the upper and left of the ring and their hidden sparks reach ORBIT_DOT_SPARK past them, so the
// drawing's box leans up and left of its rings. An invisible frame with the same reach on every side keeps the box
// centred on the rings, as every other symbol's is: the box check centres a symbol by this box)
const ORBIT_REACH = ORBIT_DOTS[0].down - ORBIT_DOT_SPARK;
const SIDE = ORBIT_BOX - ORBIT_REACH - ORBIT_REACH;
const ORBIT_FRAME_BOX = `x="${ORBIT_REACH}" y="${ORBIT_REACH}" width="${SIDE}" height="${SIDE}"`;
const ORBIT_FRAME = `<rect ${ORBIT_FRAME_BOX} fill="none" stroke="none"></rect>`;
const getOrbitDotCircle = ({ across, down }: DotAt): string =>
  `<circle cx="${across}" cy="${down}" r="4" fill="currentColor"></circle>`;
const HALF = 2;

function getThinSvg({ w, h }: Size): string {
  const style = 'stroke: currentColor; color: currentColor; stroke-width: 1.1';
  const lines = drawThinLookLines(Math.min(w, h) >= THIN_RING_MIN);
  return [
    `<svg class="lines" width="${w}" height="${h}" viewBox="0 0 ${THIN_BOX} ${THIN_BOX}"`,
    ` preserveAspectRatio="xMidYMid meet" aria-hidden="true" style="${style}"><g>${lines}</g></svg>`
  ].join('');
}

/** The Best guess line art (two rings and two dots, art-line.ts GUESS_ART, 220 square) fitted to a square slot, centred
 *  and never clipped: the drawing keeps its own proportions inside the slot's box. */
function getOrbitSvg({ w, h }: Size): string {
  const opening = `<svg class="lines" width="${w}" height="${h}" viewBox="0 0 ${ORBIT_BOX} ${ORBIT_BOX}"`;
  let closer = GUESS_ART.replace(INNER_RING, `r="${CIRCLE_INNER_RADIUS}"`);
  for (const dot of ORBIT_DOTS) {
    const spark = drawSpark([dot.across, dot.down], ORBIT_DOT_SPARK).replace('<path ', '<path opacity="0" ');
    closer = closer.replace(getOrbitDotCircle(dot), `<g>${getOrbitDotCircle(dot)}${spark}</g>`);
  }
  // (the drawing's parts sit in a <g>, as every Look symbol's do, so the slow glyph motion's rules reach them)
  return closer
    .replace(/^<svg[^>]*>/, `${opening} preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g>`)
    .replace(/<\/svg>$/, `${ORBIT_FRAME}</g></svg>`);
}

function getFrameSvg({ w, h }: Size, bite?: { x: number; y: number; r: number }): string {
  const style = 'stroke: currentColor; color: currentColor; stroke-width: 0.9; fill: none';
  return [
    `<svg class="frame" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" style="${style}">`,
    `<path d="${getFramePath(w, h, bite)}"/>${drawSpark([w / HALF, FRAME_STAR.top], FRAME_STAR.size)}</svg>`
  ].join('');
}

if (typeof module !== 'undefined') module.exports = { THIN_RING_MIN, getFrameSvg, getOrbitSvg, getThinSvg };
