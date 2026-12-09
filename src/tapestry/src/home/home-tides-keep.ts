// caps: none
// Tapestry (view): Home: which tide rows are filled and which sleep (plan: scroll speed-up, windowing). Pure: no
// Obsidian, no DOM. getTideKeep(rows, view, margins) -> { wake, sleep } (row keys): rows are `{ key, top, h, isAwake }`
// in page px, view is `{ top, h }`. An asleep row meeting the viewport widened by `keep` screens each side wakes, the
// rows touching the viewport first and then the nearest outward; an awake row wholly outside the viewport widened by
// `sleep` screens sleeps. Between the two ranges a row stays as it is (no flicker at the edge).
// getTideNear(rows, view, screens = 1) -> the keys of the rows within `screens` of the viewport, awake or not: the rows
// whose pictures and words move with the scroll (the other awake rows stand still: home-look-motion.css).
// Tested in Node: tapestry/test/home/home-tides-keep.test.js.

type KeepRow = { key: string; top: number; h: number; isAwake: boolean };
type KeepView = { top: number; h: number };
type KeepMargins = { keep: number; sleep: number };

const DEFAULT_MARGINS: KeepMargins = { keep: 3, sleep: 4 };

/** The page height of a tide row: its content and its foot. */
function getTideRowHeight(row: { contentH: number; padBottom: number }): number {
  return row.contentH + row.padBottom;
}

/** How far a row is from the viewport (0 when it touches it). */
function getGap(row: KeepRow, view: KeepView): number {
  const bottom = row.top + row.h;
  if (bottom < view.top) return view.top - bottom;
  return Math.max(0, row.top - (view.top + view.h));
}

/** Whether a row meets the range from `first` to `last` (touching counts). */
function isInRange(row: KeepRow, first: number, last: number): boolean {
  return row.top + row.h >= first && row.top <= last;
}

/** The keys of the rows within `screens` screens of the viewport (touching counts), in row order. */
function getTideNear(rows: KeepRow[], view: KeepView, screens = 1): string[] {
  return rows.filter((row) => getGap(row, view) <= screens * view.h).map((row) => row.key);
}

function getTideKeep(
  rows: KeepRow[],
  view: KeepView,
  margins: KeepMargins = DEFAULT_MARGINS
): { wake: string[]; sleep: string[] } {
  const keepFrom = view.top - margins.keep * view.h,
    keepTo = view.top + view.h + margins.keep * view.h,
    sleepFrom = view.top - margins.sleep * view.h,
    sleepTo = view.top + view.h + margins.sleep * view.h;
  const near = rows
    .filter((row) => !row.isAwake && isInRange(row, keepFrom, keepTo))
    .map((row, order) => ({ key: row.key, order, gap: getGap(row, view) }));
  const wake = near.sort((first, second) => first.gap - second.gap || first.order - second.order).map((row) => row.key);
  const sleep = rows.filter((row) => row.isAwake && !isInRange(row, sleepFrom, sleepTo)).map((row) => row.key);
  return { wake, sleep };
}

if (typeof module !== 'undefined') module.exports = { getTideKeep, getTideNear, getTideRowHeight, DEFAULT_MARGINS };
