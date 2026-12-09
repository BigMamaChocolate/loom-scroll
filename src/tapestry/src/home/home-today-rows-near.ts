// caps: none
// Tapestry (view): Home: today's rows (the board's own rows: not the hero, not the tides) move with the scroll only
// while they are within a screen of the viewport, as the tide rows do (home-tides-window.ts sets theirs). They
// start marked near, so the first paint moves as ever; one IntersectionObserver over the page takes the mark off the
// ones that are far and puts it back when they come near (css: home-look-motion.css). Without an IntersectionObserver
// (tests, old WebKit) nothing takes it off. Each draw of the feed watches the new rows and lets the old observer go.
// Tested in Node: tapestry/test/home/home-today-rows-near.test.js.
const NEAR_CLASS = 'wh-l2-near';
const NEAR_SCREENS = 1; // (the same screen as the tide near range: NEAR_SCREENS in home-tides-window.ts)
const FALLBACK_VIEW_H = 900;

const watchers = new WeakMap<object, any>();

/** Today's rows: the feed's row sections that are neither the hero nor a tide. */
function getTodayRows(feed: any): any[] {
  if (!feed || !feed.children) return [];
  return Array.from(feed.children as ArrayLike<any>).filter(
    (child: any) => child.hasClass('wh-l2-row') && !child.hasClass('wh-l2-tide') && !child.hasClass('wh-hero-row')
  );
}

/** Let the view's observer go, if it has one. */
function stopTodayRows(view: object): void {
  const watcher = watchers.get(view);
  if (watcher) watcher.disconnect();
  watchers.delete(view);
}

/**
 * Mark today's rows near and keep the mark following the viewport.
 * @param view the Home view: its feed element and its page scroller
 */
function watchTodayRows(view: any): void {
  stopTodayRows(view);
  const rows = getTodayRows(view.feedEl);
  for (const row of rows) row.addClass(NEAR_CLASS);
  const scroller = view.contentEl;
  if (typeof IntersectionObserver !== 'function' || !scroller || !rows.length) return;
  const watcher = new IntersectionObserver(
    (records) => {
      if (watchers.get(view) !== watcher) return;
      for (const record of records) {
        const target: any = record.target;
        if (record.isIntersecting) target.addClass(NEAR_CLASS);
        else target.removeClass(NEAR_CLASS);
      }
    },
    { root: scroller, rootMargin: NEAR_SCREENS * (scroller.clientHeight || FALLBACK_VIEW_H) + 'px 0px' }
  );
  watchers.set(view, watcher);
  for (const row of rows) watcher.observe(row);
}

if (typeof module !== 'undefined') module.exports = { watchTodayRows, stopTodayRows };
