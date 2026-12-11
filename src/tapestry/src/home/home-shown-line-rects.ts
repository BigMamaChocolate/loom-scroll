// caps: none
// Tapestry (view): Home: the line boxes of an element's words that the reader can see. A clamp ("...") or any clipping
// box between the words and their card hides the lines past its edge; the placing rules (clearance from curves, one
// left edge) count only the lines shown (the pure test is art/look-shown-lines.ts).
// The words' own boxes only: the empty windows a roll draws its letters in (wh-roll-win, home-roll-view.ts) are no
// words, and the boxes they reach past the text would change what is measured.
// Tested in Node: tapestry/test/home/home-shown-line-rects.test.js (with a stand-in page).
const { getShownLines } = require('../art/look-shown-lines.ts');

/** The class of the empty windows a phone roll holds (home-roll-view.ts). */
const ROLL_WINDOW = 'wh-roll-win';
const ELEMENT_NODE = 1;

/** @returns the client rects of `node's contents, the roll windows (and what is in them) left out; a node with none
 * gets one range over all its contents, as before */
function getWordRects(node: HTMLElement): DOMRect[] {
  const range = document.createRange();
  if (!node.querySelector?.('.' + ROLL_WINDOW)) {
    range.selectNodeContents(node);
    return Array.from(range.getClientRects());
  }
  const rects: DOMRect[] = [];
  for (const child of Array.from(node.childNodes) as HTMLElement[]) {
    if (child.nodeType === ELEMENT_NODE && child.classList.contains(ROLL_WINDOW)) continue;
    if (child.nodeType === ELEMENT_NODE && child.querySelector('.' + ROLL_WINDOW)) {
      rects.push(...getWordRects(child));
      continue;
    }
    range.selectNode(child);
    rects.push(...Array.from(range.getClientRects()));
  }
  return rects;
}

/** @returns the line boxes of `leaf`'s words, without the lines a clipping ancestor (up to `part`) hides */
function getShownLineRects(leaf: HTMLElement, part: HTMLElement): DOMRect[] {
  const clips: DOMRect[] = [];
  for (let ancestor: HTMLElement | null = leaf; ancestor && ancestor !== part; ancestor = ancestor.parentElement) {
    const style = getComputedStyle(ancestor);
    if (style.overflow === 'visible' && style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    clips.push(ancestor.getBoundingClientRect());
  }
  return getShownLines(getWordRects(leaf), clips);
}

if (typeof module !== 'undefined') module.exports = { getShownLineRects, getWordRects };
