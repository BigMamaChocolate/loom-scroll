// caps: none
// Tapestry (view): Home: late data never swaps what the reader is looking at (user, 2026-11-24: "Home must not jump or
// swap card content after it is shown"). The page is first drawn from the findings stored last time; the rule jobs
// finish about a second later and the zones, the shelf and the cards are read again (refreshAfterStart, and the
// channels' own changes on the way). Once the reader has left the hero-first screen and scrolled, that refresh waits:
// nothing is drawn, nothing moves. It is drawn when the page is back at the top, and a new open draws from the fresh
// findings anyway. After the start is done a change is a note the reader edited, and is drawn as before.
// Tested in Node: tapestry/test/home/home-late-hold.test.js.
import type { HomeTidePartState } from './home-view-state';
const { LANDING_AT } = require('./home-hero-state.ts');

/** @param state isFirst (the hero-first screen covers the feed), scrollTop
 * @returns {boolean} true when the reader has the feed under the eyes, so a redraw would swap or move it */
function getIsReading(state: { isFirst: boolean; scrollTop: number }): boolean {
  return !state.isFirst && state.scrollTop > LANDING_AT;
}

interface HomeLateHold extends HomeTidePartState {}
class HomeLateHold {
  // Whether the reader is looking at the feed now.
  isReadingFeed(): boolean {
    return getIsReading({ isFirst: !!this.first, scrollTop: (this.contentEl && this.contentEl.scrollTop) || 0 });
  }

  // Called first by every late redraw: true when it was held (the page stays as it is, the need is remembered).
  holdLateChange(): boolean {
    if (this.isStartDone !== false || !this.isReadingFeed()) return false;
    this.isLateHeld = true;
    return true;
  }

  // The scroll listener (home-hero.ts): back at the top, the held refresh is drawn now, once.
  joinHeld() {
    if (!this.isLateHeld || this.isReadingFeed()) return;
    this.isLateHeld = false;
    const isStartDone = this.isStartDone; // (the start may still be running: later changes stay held while reading)
    this.refreshAfterStart();
    this.isStartDone = isStartDone;
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLateHold, getIsReading };
