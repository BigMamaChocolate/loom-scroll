// caps: none
/* eslint-disable local/function-verb-name --
   every method of this mixin starts with `tide` (it belongs to the tides' loading: home-tides.ts) so no name collides
   with another slice of the Home view. */
// Tapestry (view): Home: the thread loader. While older notes load at the bottom of the feed, a thin ochre thread
// weaves across the foot of the page (an inline svg path, a gentle wave the width of a card, drawn left to right with
// stroke-dashoffset by the css, repeating only while `is-on`); no spinner. It lies over the page's bottom padding, so
// it takes no room and nothing moves when it appears. home-tides.ts switches it: tideMore() shows it, the tide
// channel's answer hides it, and it hides itself after the longest an ask may wait. Phone only (the phone asks for it;
// the css is under .tp-ph-on). Tested in Node: tapestry/test/home/home-thread-loader.test.js.

const TWO = 2;
const THREE = 3;
const THREAD = { heightPx: 12, lineWidth: 1.5, halves: 6, cardWidth: 334, giveUpMs: 4000 };
const MIDDLE = THREAD.heightPx / TWO;
/** A cubic from (0, 0) to (1, 0) with both controls at height d peaks at 0.75 d: the controls sit 6 px off the middle
 * (the band's edge), so the wave rises 4.5 px either way. */
const CONTROL = 6;
const FIRST_THIRD = 1 / THREE;
const SECOND_THIRD = TWO / THREE;
const CENTI = 100;

const round = (value: number): number => Math.round(value * CENTI) / CENTI;

/** @param width the thread's width in px (a card) @returns {string} the path of a sine-like wave from the left edge to
 * `width`, as cubic half-waves around the middle of the 12 px band */
function getThreadPath(width: number): string {
  const half = width / THREAD.halves;
  let path = `M0 ${MIDDLE}`;
  for (let index = 0; index < THREAD.halves; index++) {
    const left = index * half,
      high = MIDDLE + (index % TWO === 0 ? -CONTROL : CONTROL),
      points = [left + half * FIRST_THIRD, high, left + half * SECOND_THIRD, high, left + half, MIDDLE];
    path += ' C' + points.map(round).join(' ');
  }
  return path;
}

class WorkHomeThread {
  [member: string]: any;

  // Shows or hides the thread (one element, made the first time it is needed).
  tideLoaderShow(isOn: boolean) {
    const holder = this.rest || this.feedEl;
    if (!holder) return;
    if (this.threadTimer) clearTimeout(this.threadTimer);
    this.threadTimer = null;
    if (!this.threadEl || this.threadEl.parentElement !== holder) {
      if (!isOn) return;
      this.threadEl = this.makeThread(holder);
    }
    this.threadEl.toggleClass('is-on', isOn);
    if (isOn) this.threadTimer = setTimeout(() => this.tideLoaderShow(false), THREAD.giveUpMs);
  }

  // div.wh-thread > svg > path (pathLength 100 so the css draws it with a plain 0..100 dash).
  makeThread(holder) {
    const box = holder.createDiv({ cls: 'wh-thread', attr: { 'aria-hidden': 'true' } }),
      svg = box.createSvg('svg', {
        attr: { viewBox: `0 0 ${THREAD.cardWidth} ${THREAD.heightPx}`, width: '100%', height: String(THREAD.heightPx) }
      });
    svg.createSvg('path', { attr: { d: getThreadPath(THREAD.cardWidth), pathLength: String(CENTI), fill: 'none' } });
    return box;
  }
}

if (typeof module !== 'undefined') module.exports = { THREAD, getThreadPath, WorkHomeThread };
