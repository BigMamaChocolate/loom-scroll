// caps: none
// Tapestry (view): Home, the cards below a closed card slide up instead of jumping (FLIP). flipPhoneAround(redraw)
// measures the tops of the parts near the screen, runs the redraw (which removes the card and places everything),
// measures again, puts each part that moved back at its old place (the flip-from class, which reads the inverse offset
// from --wh-flip-dy) and lets it slide to none over 300 ms (the flip-run class). The styles live in
// home-look-motion.css (css: --tp-flip-dy, .tp-ph-flip-from, .tp-ph-flip-run, renamed by the build): nothing is set
// inline but the offset.
// It only ever moves a part's transform (never its layout), and it leaves nothing behind. The offsets are pure
// (home-flip.ts). Phone only (the caller is the card that closed up: home-card-close.ts).
// Tested in Node: tapestry/test/home/home-card-flip.test.js.
const { getFlipMoves, getPartKey } = require('./home-flip.ts');
const { FLIP_MS } = require('./home-close-kind.ts');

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
  flipPhoneAround(redraw: () => any): any {
    if (!(this.phoneMotion && this.phoneMotion())) return redraw();
    const before = this.measurePhoneFlip(),
      result = redraw(),
      play = () => this.playPhoneFlip(before, this.measurePhoneFlip());
    return result && typeof result.then === 'function' ? result.then(play) : play();
  }

  // The tops (in the window) of the parts near the screen, by the key a part keeps across a redraw.
  measurePhoneFlip(): Measured[] {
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
  playPhoneFlip(before: Measured[], after: Measured[]) {
    const byKey = new Map(after.map((entry) => [entry.key, entry.node])),
      moves = getFlipMoves(before, after).filter((move: any) => byKey.has(move.key));
    if (!moves.length) return;
    const moved: any[] = moves.map((move: any) => byKey.get(move.key));
    moves.forEach((move: any, index: number) => {
      moved[index].style.setProperty('--wh-flip-dy', `${move.dy}px`); // (css: --tp-flip-dy, renamed by the build)
      moved[index].classList.add('wh-ph-flip-from');
    });
    if (moved[0].getBoundingClientRect) moved[0].getBoundingClientRect(); // (the old place is painted before the slide)
    for (const node of moved) {
      node.classList.remove('wh-ph-flip-from');
      node.classList.add('wh-ph-flip-run');
    }
    const timers = this.phoneFlipTimers || (this.phoneFlipTimers = new Set<any>()),
      timer = setTimeout(() => {
        timers.delete(timer);
        for (const node of moved) {
          node.classList.remove('wh-ph-flip-run');
          node.style.removeProperty('--wh-flip-dy');
        }
      }, FLIP_MS + CLEAN_MARGIN_MS);
    timers.add(timer);
  }

  // The view closes: the clean-up timers stop.
  stopPhoneFlip() {
    for (const timer of this.phoneFlipTimers || []) clearTimeout(timer);
    this.phoneFlipTimers?.clear();
  }
}

// The names the other Home files still call this mixin by; they point at the verb-first methods above.
const OLD_NAMES: Record<string, string> = {
  phoneFlipAround: 'flipPhoneAround',
  phoneFlipMeasure: 'measurePhoneFlip',
  phoneFlipPlay: 'playPhoneFlip',
  phoneFlipStop: 'stopPhoneFlip'
};
for (const [oldName, newName] of Object.entries(OLD_NAMES)) {
  Object.defineProperty(HomeCardFlip.prototype, oldName, {
    value: function callByNewName(this: any, ...args: unknown[]) {
      return this[newName](...args);
    },
    writable: true,
    configurable: true
  });
}

if (typeof module !== 'undefined') module.exports = { HomeCardFlip };
