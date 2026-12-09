// caps: none
// Tapestry (view): Home: the line boxes of an element's words that the reader can see. A clamp ("...") or any clipping
// box between the words and their card hides the lines past its edge; the placing rules (clearance from curves, one
// left edge) count only the lines shown (the pure test is art/look-shown-lines.ts).
// Tested in Node: tapestry/test/home/home-shown-line-rects.test.js (with a stand-in page).
const { getShownLines } = require('../art/look-shown-lines.ts');

/** @returns the line boxes of `leaf`'s words, without the lines a clipping ancestor (up to `part`) hides */
function getShownLineRects(leaf: HTMLElement, part: HTMLElement): DOMRect[] {
  const range = document.createRange();
  range.selectNodeContents(leaf);
  const clips: DOMRect[] = [];
  for (let ancestor: HTMLElement | null = leaf; ancestor && ancestor !== part; ancestor = ancestor.parentElement) {
    const style = getComputedStyle(ancestor);
    if (style.overflow === 'visible' && style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    clips.push(ancestor.getBoundingClientRect());
  }
  return getShownLines(Array.from(range.getClientRects()), clips);
}

if (typeof module !== 'undefined') module.exports = { getShownLineRects };
