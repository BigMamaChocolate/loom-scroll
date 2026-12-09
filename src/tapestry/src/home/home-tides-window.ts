// caps: none
/* eslint-disable local/function-verb-name, no-param-reassign --
   every method of this mixin starts with `tide` so no name collides with another slice of the Home view; a row entry
   (tideSections) is the record of its own row: sleeping and waking update it. */
// Tapestry (view): Home: the tide rows far from the viewport sleep, the near ones wake (scroll speed-up). A sleeping
// row keeps its section (and its height) but its stage is empty and its slots are out of lookParts and cardEls, so the
// page's placing, fitting and measuring passes only ever see what is near. getTideKeep (home-tides-keep.ts) decides;
// tideWindow() looks on the next frame, at most one frame queued; rows that meet the viewport wake at once and the
// other near ones one per frame. A column layout (narrow, phone) has rows as tall as their words, so a sleeping row
// pins the height it measured (kept across Back by tideHeightsState / tideUseHeights) and a row that wakes above the
// viewport moves scrollTop by its height change so the reader's place holds.
// Where the browser has an IntersectionObserver (the user lifted the no-observer rule for this pass, 2026-11-08) the
// sections are observed once instead of measured on each pass: one observer with the keep range as its root margin
// wakes a row that enters it, one with the sleep range sleeps a row that leaves it (the gap between the two is the
// no-flicker
// band) and one with a screen sets the near class. Without one (tests, old WebKit) the frame pass above stays.
// Tested in Node: tapestry/test/home/home-tides-window.test.js and home-tides-window-observer.test.js.
const { getTideKeep, getTideNear, getTideRowHeight, DEFAULT_MARGINS } = require('./home-tides-keep.ts');
const { makePlaceStages } = require('./home-tides-stages.ts');

const FALLBACK_VIEW_H = 900;
const HALF = 2;
const WAKE_SCREENS = DEFAULT_MARGINS.keep;
const SLEEP_SCREENS = DEFAULT_MARGINS.sleep;
const NEAR_SCREENS = 1;

/** One frame later (at once where requestAnimationFrame is missing: tests, as home-keep-scroll.ts does). */
const runLater = (step: () => void): void => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(step);
  else step();
};

class HomeTidesWindow {
  [member: string]: any;

  // Look at the window on the next frame; two calls in one frame are one look.
  tideWindow() {
    if (this.tideWindowObserve()) return;
    if (this.tideWindowQueued) return;
    this.tideWindowQueued = true;
    runLater(() => {
      this.tideWindowQueued = false;
      this.tideWindowNow();
    });
  }

  // Whether the observers do the windowing (then the scroll listener has nothing to ask).
  tideWindowIsObserved(): boolean {
    return !!this.tideWatchers;
  }

  // Observe each tide section once (new ones join, ones no longer on the page are let go); false where there is no
  // IntersectionObserver, which leaves the frame pass to do the work. The margins are in px, so a new screen height
  // makes the observers again.
  tideWindowObserve(): boolean {
    const scroller = this.contentEl;
    if (typeof IntersectionObserver !== 'function' || !scroller || !this.tideSections) return false;
    const height = scroller.clientHeight || FALLBACK_VIEW_H;
    if (this.tideWatchers && this.tideWatchers.height !== height) this.tideWindowStop();
    if (!this.tideWatchers) this.tideWatchers = this.tideWindowWatchers(height);
    this.tideWindowSync(this.tideWatchers);
    return true;
  }

  // The watchers' sections follow the page's: new ones are observed, ones that left it are let go.
  tideWindowSync({ seen, list }) {
    const live = new Set([...this.tideSections.values()].map((entry) => entry.section));
    for (const section of [...seen.keys()]) {
      if (live.has(section)) continue;
      for (const watcher of list) watcher.unobserve(section);
      seen.delete(section);
    }
    for (const entry of this.tideSections.values()) {
      if (seen.has(entry.section)) continue;
      seen.set(entry.section, entry);
      for (const watcher of list) watcher.observe(entry.section);
    }
  }

  // The three observers over the page's scroller; their callbacks wake, sleep and mark near.
  tideWindowWatchers(height: number) {
    const seen = new Map<any, any>(),
      make = (screens: number, step: (record: any, entry: any) => void) =>
        new IntersectionObserver(
          (records) => {
            for (const record of records) {
              const entry = seen.get(record.target);
              if (entry && this.tideSections && this.tideSections.get(entry.key) === entry) step(record, entry);
            }
          },
          { root: this.contentEl, rootMargin: screens * height + 'px 0px' }
        );
    const wake = make(WAKE_SCREENS, (record, entry) => this.tideWindowEntered(record, entry)),
      sleep = make(SLEEP_SCREENS, (record, entry) => this.tideWindowLeft(record, entry)),
      near = make(NEAR_SCREENS, (record, entry) => this.tideWindowSeenNear(record, entry));
    return { seen, height, list: [wake, sleep, near] };
  }

  // A row came into the keep range: it wakes at once when it meets the viewport, else in turn, one per frame.
  tideWindowEntered(record, entry) {
    if (!record.isIntersecting || entry.isAwake) return;
    const scroller = this.contentEl,
      base = scroller.getBoundingClientRect ? scroller.getBoundingClientRect().top : 0,
      box = record.boundingClientRect;
    if (box.bottom >= base && box.top <= base + (scroller.clientHeight || FALLBACK_VIEW_H)) {
      this.tideWakeRow(entry);
      return;
    }
    this.tideWakeQueue = (this.tideWakeQueue || []).filter((key) => key !== entry.key).concat(entry.key);
    this.tideWakeNext();
  }

  // A row left the sleep range: it sleeps (and drops out of the wake queue).
  tideWindowLeft(record, entry) {
    if (record.isIntersecting || !entry.isAwake) return;
    this.tideWakeQueue = (this.tideWakeQueue || []).filter((key) => key !== entry.key);
    this.tideSleepRow(entry);
  }

  // A row came within a screen of the viewport, or went from it: the near class follows (awake rows only).
  tideWindowSeenNear(record, entry) {
    this.tideNearKeys = this.tideNearKeys || new Set();
    if (record.isIntersecting) this.tideNearKeys.add(entry.key);
    else this.tideNearKeys.delete(entry.key);
    this.tideWindowNearRow(entry);
  }

  // The view is closing: the observers let go of everything.
  tideWindowStop() {
    if (!this.tideWatchers) return;
    for (const watcher of this.tideWatchers.list) watcher.disconnect();
    this.tideWatchers = undefined;
    this.tideWakeQueue = [];
  }

  // Sleep the rows far from the viewport, wake the near ones (the ones meeting the viewport at once, the rest one per
  // frame). Skipped when the page moved less than half a screen since the last look, unless forced.
  tideWindowNow(isForced = false) {
    const view = this.tideWindowView(),
      sections = this.tideSections;
    if (!view || !(isForced || this.tideWindowMoved(view))) return;
    this.tideWindowAt = view.top;
    const rows = this.tideHeightsRead(),
      { wake, sleep } = getTideKeep(rows, view),
      touching = new Set(
        rows.filter((row) => row.top + row.h >= view.top && row.top <= view.top + view.h).map((row) => row.key)
      );
    for (const key of sleep) this.tideSleepRow(sections.get(key));
    for (const key of wake) if (touching.has(key)) this.tideWakeRow(sections.get(key));
    this.tideWindowNear(rows, view);
    this.tideWakeQueue = wake.filter((key) => !touching.has(key));
    this.tideWakeNext();
    this.tideCheck();
  }

  // Only the awake rows within a screen of the viewport carry wh-l2-near: the css moves their pictures and words with
  // the scroll, so the others hold no compositor layer. The near keys are kept for rows that wake later.
  tideWindowNear(rows, view) {
    this.tideNearKeys = new Set(getTideNear(rows, view));
    for (const entry of this.tideSections.values()) this.tideWindowNearRow(entry);
  }

  // Put the near class on or take it off one row, by the near keys of the last look.
  tideWindowNearRow(entry) {
    const isNear = entry.isAwake && !!this.tideNearKeys && this.tideNearKeys.has(entry.key);
    if (isNear) entry.section.addClass('wh-l2-near');
    else entry.section.removeClass('wh-l2-near');
  }

  // The viewport in page px, or null when there is nothing to window.
  tideWindowView(): { top: number; h: number } | null {
    const scroller = this.contentEl;
    if (!this.tideSections || !this.tideSections.size || !scroller) return null;
    return { top: scroller.scrollTop || 0, h: scroller.clientHeight || FALLBACK_VIEW_H };
  }

  // Whether the page moved half a screen since the last look (a first look always counts).
  tideWindowMoved(view: { top: number; h: number }): boolean {
    return this.tideWindowAt === undefined || Math.abs(view.top - this.tideWindowAt) >= view.h / HALF;
  }

  // Each section's place and height in page px, in row order, from one pass of reads.
  tideHeightsRead(): Array<{ key: string; top: number; h: number; isAwake: boolean }> {
    const scroller = this.contentEl,
      scrollTop = (scroller && scroller.scrollTop) || 0,
      base = scroller && scroller.getBoundingClientRect ? scroller.getBoundingClientRect().top : 0;
    return [...(this.tideSections || new Map()).values()].map((entry) => {
      const box = entry.section.getBoundingClientRect ? entry.section.getBoundingClientRect() : { top: 0 };
      return {
        key: entry.key,
        top: box.top - base + scrollTop,
        h: entry.section.offsetHeight || getTideRowHeight(entry.row),
        isAwake: entry.isAwake
      };
    });
  }

  // Wake the queued near rows, one per frame.
  tideWakeNext() {
    if (this.tideWakePending || !(this.tideWakeQueue || []).length) return;
    this.tideWakePending = true;
    runLater(() => {
      const entry = this.tideSections && this.tideSections.get(this.tideWakeQueue.shift()),
        next = () => {
          this.tideWakePending = false;
          this.tideWakeNext();
        };
      if (!entry || entry.isAwake) next();
      else if (this.layout === 'look') this.tideWakeSpread(entry, next);
      else {
        this.tideWakeRow(entry);
        next();
      }
    });
  }

  // A board row that wakes out of sight is drawn in one frame and its slots are placed and fitted in short steps, one
  // per frame (place; buttons and clearance; text and words: home-tides-stages.ts): their measuring forces layouts, and
  // a whole row of them was one 40 to 90 ms frame, the scroll hitch. A board row's height is its plan's, so nothing
  // around it moves while its slots arrive. `done` runs when the last step is done.
  tideWakeSpread(entry, done: () => void) {
    this.tideFillRow(entry);
    const waiting = entry.items.flatMap((item) =>
        makePlaceStages(this, item).map((stage) => () => {
          if (entry.isAwake && entry.items.includes(item)) stage();
        })
      ),
      step = () => {
        waiting.shift()?.();
        if (waiting.length && entry.isAwake) {
          runLater(step);
          return;
        }
        if (entry.isAwake) this.tideWakeFinish(entry);
        done();
      };
    runLater(step);
  }

  // The end of a wake: the row's marks, its near class and its notes reported (tideWakeRow does the same at once).
  tideWakeFinish(entry) {
    this.tideWakeMarks(entry);
    this.tideWindowNearRow(entry);
    this.tideReport(this.tideRowsCards([entry.row]));
  }

  // A row far away: its stage emptied, its slots out of the page's lists. A column keeps the height it had.
  tideSleepRow(entry) {
    const { section, stage } = entry;
    if (this.layout !== 'look') {
      entry.height = section.offsetHeight;
      section.style.height = entry.height + 'px';
    }
    stage.empty();
    for (const item of entry.items) {
      const cardId = item.part.source.kind === 'card' ? item.part.source.cardId : undefined;
      if (cardId !== undefined && this.cardEls) this.cardEls.delete(cardId);
    }
    entry.items = [];
    entry.isAwake = false;
    this.tideSyncParts();
    section.addClass('wh-l2-asleep');
    this.tideWindowNearRow(entry);
  }

  // A row near the viewport: filled and placed again, its remembered marks put back. A column row above the viewport
  // that comes out taller or shorter moves scrollTop by the change.
  tideWakeRow(entry) {
    const { section, row } = entry,
      scroller = this.contentEl,
      isColumn = this.layout !== 'look',
      scrollTop = (scroller && scroller.scrollTop) || 0,
      before = section.offsetHeight,
      base = scroller && scroller.getBoundingClientRect ? scroller.getBoundingClientRect().top : 0,
      top = section.getBoundingClientRect ? section.getBoundingClientRect().top - base + scrollTop : 0;
    this.tideFillRow(entry);
    this.tidePlaceNew(entry.items);
    this.tideWakeMarks(entry);
    if (isColumn && scroller && top + before < scrollTop)
      scroller.scrollTop = scrollTop + (section.offsetHeight - before);
    section.removeClass('wh-l2-asleep');
    this.tideWindowNearRow(entry);
    this.tideReport(this.tideRowsCards([row]));
  }

  // The marks a woken row had, put back from the cache; one pass over the page when the row was never marked.
  tideWakeMarks(entry) {
    const cached = this.tideMarks && this.tideMarks.get(entry.key);
    if (!cached) {
      this.tideMark();
      return;
    }
    for (const item of entry.items) if (cached[item.part.id]) this.tideMarkSlot(item, cached[item.part.id]);
  }

  // The heights a column's rows have now (awake: measured, asleep: pinned), by row key; the board has none (its rows
  // are as tall as planned). Kept across Back by home-keep-scroll.ts.
  tideHeightsState(): Record<string, number> {
    const heights: Record<string, number> = {};
    if (this.layout === 'look') return heights;
    for (const [key, entry] of this.tideSections || []) {
      const height = entry.isAwake ? entry.section.offsetHeight : entry.height;
      if (height > 0) heights[key] = height;
    }
    return heights;
  }

  // Heights from the last open: the next draw starts its placeholders at them.
  tideUseHeights(heights) {
    this.tideKnownHeights = heights || undefined;
  }

  // After a width change the board's sleeping rows are as tall as their re-laid plan.
  tideHeightsReset() {
    if (this.layout !== 'look') return;
    for (const entry of (this.tideSections || new Map()).values())
      if (!entry.isAwake) entry.section.style.height = getTideRowHeight(entry.row) + 'px';
  }
}

if (typeof module !== 'undefined') module.exports = { HomeTidesWindow };
