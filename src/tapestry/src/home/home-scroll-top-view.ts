// caps: none
// Tapestry (view): the caret's scroll to the top, driven by hand (the plan is home-scroll-top.ts). It sets scrollTop
// every frame, aiming at 0 from the fixed start, so a tide row that wakes and changes the page's height cannot stop it
// early (the browser's own smooth scroll does, most readily in WebKit). One tap always ends at scrollTop 0. A touch, a
// wheel turn or a key on the page stops it at once; reduced motion jumps.
// Tested in Node: tapestry/test/home/home-scroll-top-view.test.js.
const { getScrollTopPlan, getScrollTopAt, isScrollTopDone } = require('./home-scroll-top.ts');
const { startFrame } = require('../pieces/owned-timers.ts');

/** What puts the reader's hand on the page: any of these ends the run where it is. */
const HAND_EVENTS = ['touchstart', 'wheel', 'pointerdown', 'keydown'];

type Options = {
  /** reduced motion: jump, no ease */
  isStill?: boolean;
  /** called once when the page has arrived at the top (not when the reader stopped it) */
  onArrive?: () => void;
  /** (tests) the frame scheduler and the clock */
  raf?: (step: () => void) => void;
  now?: () => number;
  /** the view whose close stops the run (none: a plain frame) */
  owner?: object;
};

const runs = new WeakMap<object, () => void>();

/** Starts a run on the scroll area; returns the function that stops it (and lets go of the hand listeners). */
function holdRun(scroller: any): { stop: () => void; isOver: () => boolean } {
  let isOver = false;
  const stop = () => {
    isOver = true;
    for (const name of HAND_EVENTS) scroller.removeEventListener?.(name, stop);
    runs.delete(scroller);
  };
  for (const name of HAND_EVENTS) scroller.addEventListener?.(name, stop, { passive: true });
  runs.set(scroller, stop);
  return { stop, isOver: () => isOver };
}

/** The scroll area handed in is the thing scrolled: its scrollTop is set here, frame by frame. */
const setScrollTop = (scroller: any, top: number): void => void Object.assign(scroller, { scrollTop: top });

/** Scrolls `scroller` to 0 and returns a function that stops the run. A run already going on the same scroller is
 * stopped first. */
function scrollToTop(scroller: any, options: Options = {}): () => void {
  runs.get(scroller)?.();
  const { isStill = false, onArrive = () => undefined } = options;
  if (isStill) {
    setScrollTop(scroller, 0);
    onArrive();
    return () => undefined;
  }
  const raf =
      options.raf || ((step) => (options.owner ? startFrame(options.owner as any, step) : requestAnimationFrame(step))),
    now = options.now || (() => performance.now()),
    run = holdRun(scroller),
    plan = getScrollTopPlan({ scrollTop: scroller.scrollTop || 0, viewH: scroller.clientHeight || 0 }),
    began = now();
  if (plan.jumpTo !== null) setScrollTop(scroller, plan.jumpTo);
  const step = () => {
    if (run.isOver()) return;
    const elapsed = now() - began;
    setScrollTop(scroller, getScrollTopAt({ from: plan.from, elapsed }));
    if (!isScrollTopDone({ top: scroller.scrollTop || 0, elapsed })) return raf(step);
    setScrollTop(scroller, 0); // (the cap: whatever the page did meanwhile, the tap ends at the top)
    run.stop();
    onArrive();
  };
  raf(step);
  return run.stop;
}

if (typeof module !== 'undefined') module.exports = { scrollToTop };
