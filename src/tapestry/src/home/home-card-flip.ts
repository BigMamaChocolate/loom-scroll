// caps: none
/* eslint-disable local/function-verb-name --
   every method of this mixin starts with `phoneFlip`, so no name collides with another slice of the Home view. */
// Tapestry (view): Home, the cards below a closed card slide up instead of jumping (FLIP). phoneFlipAround(redraw)
// measures the tops of the parts near the screen, runs the redraw (which removes the card and places everything),
// measures again, puts each part that moved back at its old place with an inverse translateY and lets it slide to none
// over 300 ms. It only ever moves a part's transform (never its layout), and it leaves nothing behind. The offsets are
// pure (home-flip.ts). Phone only (the caller is the card that closed up: home-card-close.ts).
// Tested in Node: tapestry/test/home/home-card-flip.test.js.
const { getFlipMoves, getPartKey } = require('./home-flip.ts');
const { FLIP_MS } = require('./home-close-kind.ts');

const EASING = 'cubic-bezier(.65, 0, .35, 1)';
/** Parts farther than this many screens from the screen are not measured (they slide out of sight anyway). */
const NEAR_SCREENS = 1.5;
/** The screen's height when there is no window to ask (a test). */
const SCREEN_FALLBACK_PX = 800;
/** The clean-up comes a little after the slide. */
const CLEAN_MARGIN_MS = 40;

type Measured = { key: string; top: number; node: any };

class HomeCardFlip {
  [member: string]: any;

  // Runs `redraw` (it may be async: the next task card is drawn after the jobs rerun) and slides the parts that moved.
  // Without motion it is only `redraw`.
  phoneFlipAround(redraw: () => any): any {
    if (!(this.phoneMotion && this.phoneMotion())) return redraw();
    const before = this.phoneFlipMeasure(),
      result = redraw(),
      play = () => this.phoneFlipPlay(before, this.phoneFlipMeasure());
    return result && typeof result.then === 'function' ? result.then(play) : play();
  }

  // The tops (in the window) of the parts near the screen, by the key a part keeps across a redraw.
  phoneFlipMeasure(): Measured[] {
    const screen = typeof window !== 'undefined' ? window.innerHeight : SCREEN_FALLBACK_PX,
      limit = screen * NEAR_SCREENS;
    return (this.lookParts || []).flatMap((item: any) => {
      const box = item.el && item.el.getBoundingClientRect ? item.el.getBoundingClientRect() : null;
      return box && box.bottom > -limit && box.top < limit
        ? [{ key: getPartKey(item), top: box.top, node: item.el }]
        : [];
    });
  }

  // Each part that moved starts at its old place and transitions to its new one.
  phoneFlipPlay(before: Measured[], after: Measured[]) {
    const byKey = new Map(after.map((entry) => [entry.key, entry.node])),
      moves = getFlipMoves(before, after).filter((move: any) => byKey.has(move.key));
    if (!moves.length) return;
    for (const move of moves) byKey.get(move.key).style.transform = `translateY(${move.dy}px)`;
    const moved: any[] = moves.map((move: any) => byKey.get(move.key));
    if (moved[0].getBoundingClientRect) moved[0].getBoundingClientRect(); // (the old place is painted before the slide)
    for (const node of moved) {
      node.style.transition = `transform ${FLIP_MS}ms ${EASING}`;
      node.style.transform = 'none';
    }
    const timers = this.phoneFlipTimers || (this.phoneFlipTimers = new Set<any>()),
      timer = setTimeout(() => {
        timers.delete(timer);
        for (const node of moved) {
          node.style.transition = '';
          node.style.transform = '';
        }
      }, FLIP_MS + CLEAN_MARGIN_MS);
    timers.add(timer);
  }

  // The view closes: the clean-up timers stop.
  phoneFlipStop() {
    for (const timer of this.phoneFlipTimers || []) clearTimeout(timer);
    this.phoneFlipTimers?.clear();
  }
}

if (typeof module !== 'undefined') module.exports = { HomeCardFlip };
