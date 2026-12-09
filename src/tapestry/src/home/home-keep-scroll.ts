// caps: none
// Tapestry (view): Home keeps its place. Opening a note in Home's tab closes Home; Obsidian's Back opens it again and
// hands back what getEphemeralState saved (as it does for a note's scroll), so the feed returns to where it was.

import type { HomeTidePartState } from './home-view-state';
const { getFeedAnchor, getAnchorShift } = require('./home-keep-anchor.ts');
const { startTimeout, startFrame } = require('../pieces/owned-timers.ts');

/** Frames to keep trying while the page is still too short (pictures and tides still growing it). */
const KEEP_SCROLL_TRIES = 60;
/** Frames the page must hold the saved card at its offset before the restore lets go. */
const KEEP_SCROLL_STEADY = 12;
/** One frame, where requestAnimationFrame is missing (tests). */
const FRAME_MS = 16;

// (the restore loop each view has running: a newer restore or the view closing cancels it)
const restoreRuns = new WeakMap<object, { isStopped: boolean }>();

/** Stops the view's scroll-restore loop, if one is running (the view closes). */
function stopRestoreScroll(view: object): void {
  const run = restoreRuns.get(view);
  if (run) run.isStopped = true;
  restoreRuns.delete(view);
}

interface HomeKeepScroll extends HomeTidePartState {}
class HomeKeepScroll {
  // Obsidian asks for this when the tab moves on to a note; it lands in the tab's Back history.
  getEphemeralState() {
    const top = this.contentEl ? this.contentEl.scrollTop : 0;
    // (the tide rows of a column layout are as tall as their words: their heights ride along so the next open can
    // start its placeholders at them)
    const anchor = top > 0 && this.contentEl ? getFeedAnchor(this.contentEl, this.cardEls) : undefined;
    return {
      homeScroll: top > 0 ? top : this.keptTop || 0,
      homeAnchor: anchor,
      tideHeights: this.tideHeightsState?.()
    };
  }

  // Obsidian calls this on Back (before or after onOpen has drawn the feed, so both orders work).
  setEphemeralState(state) {
    const top = state && state.homeScroll;
    if (this.tideUseHeights) this.tideUseHeights(state && state.tideHeights);
    if (!(top > 0)) return;
    this.wantScroll = top;
    this.wantAnchor = state.homeAnchor;
    if (this.feedReady) this.restoreScroll();
  }

  // The feed is drawn: go back to the saved place, if there is one.
  markFeedReady() {
    this.feedReady = true;
    if (this.wantScroll) this.restoreScroll();
  }

  // Back to the saved place: the page scrolls, retried each frame until the page is tall enough or the person scrolls
  // themselves.
  restoreScroll() {
    const top = this.wantScroll;
    this.wantScroll = 0;
    this.keptTop = top;
    const element = this.contentEl,
      runNextFrame = (step) =>
        typeof requestAnimationFrame === 'function' ? startFrame(this, step) : startTimeout(this, step, FRAME_MS);
    const anchor = this.wantAnchor;
    this.wantAnchor = undefined;
    stopRestoreScroll(this); // (a restore still looping for this page is replaced, not run beside this one)
    const run = { isStopped: false };
    restoreRuns.set(this, run);
    let tries = 0,
      last = -1,
      steady = 0;
    const step = () => {
      if (run.isStopped) return;
      if (last >= 0 && Math.abs(element.scrollTop - last) > 1) return; // the person scrolled: leave it
      // (the saved card goes back to its offset wherever the page's heights have settled to; the pixel place is the
      // first guess and the fallback when that card is not on the page)
      const shift = anchor && last >= 0 ? getAnchorShift(element, this.cardEls, anchor) : undefined;
      const aim = shift === undefined ? top : element.scrollTop + shift;
      element.scrollTop = aim;
      last = element.scrollTop;
      steady = Math.abs(last - aim) <= 1 ? steady + 1 : 0;
      // (with a card to hold, the page must stay put for a few frames: pictures and clips still change heights)
      if (steady >= (anchor ? KEEP_SCROLL_STEADY : 1) || ++tries >= KEEP_SCROLL_TRIES) return;
      runNextFrame(step);
    };
    step();
    this.tideWindow?.(); // (the tide rows near the place are filled, the far ones sleep)
  }
}

if (typeof module !== 'undefined') module.exports = { HomeKeepScroll, KEEP_SCROLL_TRIES, stopRestoreScroll };
