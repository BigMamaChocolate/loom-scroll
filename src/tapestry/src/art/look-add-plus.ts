// caps: none
// Tapestry (art): the plus sign on the dotted "Add more projects" card: thin line art in the symbols' own stroke
// (a ring and two crossing lines, with the symbols' small centre dot), so the card hints that a tap makes a project.
// One motif per card; the colour is the holder's `currentColor` (the line-art accent role in css). Pure: no DOM.
// Tested in Node: tapestry/test/art/look-add-plus.test.js.
const { drawDot, drawLine, drawRing } = require('./look-parts.ts');

/** The plus's drawing box, px: the ring's radius plus a little room for the stroke. */
const PLUS_SIZE = 96;
const RING_RADIUS = 44;
const ARM = 20;
const HALF = 2;

/** @returns a whole svg of the plus (ring, two arms, centre dot), PLUS_SIZE square, drawn in `currentColor` */
function drawAddPlus(): string {
  const mid = PLUS_SIZE / HALF;
  const body =
    // (the ring is a group of its own: on hover css turns it dotted and spins it, and the cross stays still)
    `<g class="wh-l2-plus-ring">${drawRing([mid, mid], RING_RADIUS)}</g>` +
    drawLine([mid - ARM, mid], [mid + ARM, mid], 1) +
    drawLine([mid, mid - ARM], [mid, mid + ARM], 1) +
    drawDot([mid, mid]);
  const style = 'stroke: currentColor; color: currentColor; stroke-width: 1.1';
  return (
    `<svg class="lines" width="${PLUS_SIZE}" height="${PLUS_SIZE}" viewBox="0 0 ${PLUS_SIZE} ${PLUS_SIZE}"` +
    ` aria-hidden="true" style="${style}"><g>${body}</g></svg>`
  );
}

if (typeof module !== 'undefined') module.exports = { PLUS_SIZE, drawAddPlus };
