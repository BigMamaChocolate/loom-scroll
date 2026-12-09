// caps: none
// Tapestry (pure): the caret's way to the top of the phone page. Far down, the tide rows above sleep at planned
// heights and wake as the scroll passes them, so the page's height changes under a browser's own smooth scroll and
// WebKit stops it early. The view (home-scroll-top-view.ts) drives the scroll itself, frame by frame, from this plan:
// if the page is more than two screens down it jumps to two screens from the top first, then eases the rest over a
// short fixed time, aiming at 0 every frame. Tested in Node: tapestry/test/home/home-scroll-top.test.js.

const SCROLL_TOP = { jumpScreens: 2, easeMs: 450, capMs: 1200 };
const CUBE = 3;

/** @param scrollTop where the page is @param viewH the scroll area's height
 * @returns {{jumpTo: number|null, from: number}} the place to jump to first (null: none) and where the ease starts */
function getScrollTopPlan({ scrollTop, viewH }: { scrollTop: number; viewH: number }) {
  const limit = SCROLL_TOP.jumpScreens * viewH;
  if (viewH > 0 && scrollTop > limit) return { jumpTo: limit, from: limit };
  return { jumpTo: null, from: scrollTop };
}

/** @param from where the ease starts @param elapsed ms since it began @returns {number} the position to set:
 * ease-out (cubic) from `from` to 0 over the ease time; 0 from then on */
function getScrollTopAt({ from, elapsed }: { from: number; elapsed: number }): number {
  const done = Math.min(1, Math.max(0, elapsed / SCROLL_TOP.easeMs));
  return from * Math.pow(1 - done, CUBE);
}

/** @returns {boolean} the scroll is over: at the top once the ease has run, or the cap is reached (the view then
 * sets 0) */
function isScrollTopDone({ top, elapsed }: { top: number; elapsed: number }): boolean {
  if (elapsed >= SCROLL_TOP.capMs) return true;
  return top <= 0 && elapsed >= SCROLL_TOP.easeMs;
}

if (typeof module !== 'undefined') module.exports = { SCROLL_TOP, getScrollTopPlan, getScrollTopAt, isScrollTopDone };
