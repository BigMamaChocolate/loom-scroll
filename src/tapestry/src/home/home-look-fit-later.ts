// caps: none
// Tapestry (view): Home: which slots are fitted now and which in later frames (page-open speed-up). Fitting a slot's
// buttons, clearance and words measures with forced layouts; all 33 slots of an open in one frame were 110 ms of a
// 300 ms first draw. So the board fits the slots on screen (and a screen ahead) at once and the others row by row in
// the frames after, a few ms a frame. A board slot's size never depends on its words, so nothing moves when the late
// ones are fitted. A column and the phone fit everything at once (their rows grow to their words).
// Tested in Node: tapestry/test/home/home-look-fit-later.test.js.

const { startFrame } = require('../pieces/owned-timers.ts');

type Screen = { top: number; bottom: number };
type Box = { top: number; bottom: number };
type Slot = { row?: string; el: { isConnected?: boolean; getBoundingClientRect?: () => Box } };
type Frame = {
  requestFrame?: (step: () => void) => unknown;
  now: () => number;
  budgetMs: number;
  isStale?: () => boolean; // (a newer placing has started: the rows still waiting are dropped)
};

/** What a card off screen carries from its placing until it is fitted in a later frame. */
const WAITING = 'data-wh-fit-waiting';

/** The ms of fitting one later frame may spend before it hands over to the next. */
const FRAME_BUDGET_MS = 6;
/** How much of a screen above and below the screen counts as on screen (a short scroll finds fitted slots). */
const BEHIND_SCREENS = 0.5;
const AHEAD_SCREENS = 1;

/** The frames of the page (none in Node: everything is fitted at once); they stop when the view `owner` closes. */
const getPageFrame = (owner?: object): Frame => ({
  requestFrame:
    typeof requestAnimationFrame === 'function'
      ? (step) => (owner ? startFrame(owner as any, step) : requestAnimationFrame(step))
      : undefined,
  now: () => performance.now(),
  budgetMs: FRAME_BUDGET_MS
});

/**
 * The parts of the window the reader sees or is about to see, in the window's own px: the scroller's box where the
 * page is now, and where it will be once a redraw or a Back has put the scroll back (view.drawScrollTop, wantScroll).
 * Undefined when the page is not laid out (then every slot is fitted at once).
 */
function getLookScreens(view: any): Screen[] | undefined {
  const scroller = view.contentEl;
  if (!scroller || typeof scroller.getBoundingClientRect !== 'function') return undefined;
  const box: Box = scroller.getBoundingClientRect(),
    height = box.bottom - box.top;
  if (!(height > 0)) return undefined;
  const live = scroller.scrollTop || 0,
    tops = new Set<number>([live, view.wantScroll || live, view.drawScrollTop || live]);
  return [...tops].map((top) => ({
    top: box.top + (top - live) - height * BEHIND_SCREENS,
    bottom: box.bottom + (top - live) + height * AHEAD_SCREENS
  }));
}

/** The slots that meet one of the screens (`now`) and the others (`later`), in order; with no screen all are `now`. */
function splitByScreen<Item extends Slot>(items: Item[], screens?: Screen[]): { now: Item[]; later: Item[] } {
  if (!screens || !screens.length) return { now: items, later: [] };
  const now: Item[] = [],
    later: Item[] = [];
  for (const item of items) {
    const box = item.el.getBoundingClientRect?.(),
      isSeen = !box || screens.some((screen) => box.bottom > screen.top && box.top < screen.bottom);
    (isSeen ? now : later).push(item);
  }
  return { now, later };
}

/** The slots in runs of the same row, in order (a row is fitted whole, so its buttons end on one line). */
function getRowGroups<Item extends Slot>(items: Item[]): Item[][] {
  const groups: Item[][] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last[0].row === item.row) last.push(item);
    else groups.push([item]);
  }
  return groups;
}

/**
 * Fit the waiting slots row by row in the coming frames, each frame until its few ms are spent; a slot that left the
 * page meanwhile is skipped. Without frames (Node) they are fitted at once. When `frame.isStale()` turns true the rows
 * still waiting are dropped: the newer placing fits them itself.
 */
function fitLookLater<Item extends Slot>(items: Item[], fit: (row: Item[]) => void, frame: Frame = getPageFrame()) {
  const groups = getRowGroups(items);
  const fitNext = () => {
    if (frame.isStale?.()) return void (groups.length = 0);
    const live = (groups.shift() || []).filter((item) => item.el.isConnected !== false);
    if (live.length) fit(live);
  };
  const { requestFrame } = frame;
  if (!requestFrame) {
    while (groups.length) fitNext();
    return;
  }
  const step = () => {
    const start = frame.now();
    do fitNext();
    while (groups.length && frame.now() - start < frame.budgetMs);
    if (groups.length) requestFrame(step);
  };
  if (groups.length) requestFrame(step);
}

type Run = { generation: number; waiting: Set<any> };
const runs = new WeakMap<object, Run>();

/**
 * A fit pass of the view begins. The page's own placing (`isPlacing`) ends the old loop of waiting rows: the slots it
 * left are forgotten as fitted (so this placing fits them) and no longer wait. Returns the test "a newer placing came".
 */
function getLookFitStale(view: object, isPlacing: boolean): () => boolean {
  const run = runs.get(view) || { generation: 0, waiting: new Set() };
  runs.set(view, run);
  if (isPlacing) {
    run.generation += 1;
    for (const item of run.waiting) {
      item.fitKey = undefined;
      item.el.removeAttribute?.(WAITING);
    }
    run.waiting.clear();
  }
  const mine = run.generation;
  return () => run.generation !== mine;
}

/** The slots now waiting for a later frame (`isDone`: they are fitted, so they wait no more). */
function setLookWaiting(view: object, items: any[], isDone = false): void {
  const run = runs.get(view);
  for (const item of items) {
    if (isDone) run?.waiting.delete(item);
    else run?.waiting.add(item);
  }
}

if (typeof module !== 'undefined')
  module.exports = {
    WAITING,
    getLookFitStale,
    setLookWaiting,
    fitLookLater,
    getPageFrame,
    getLookScreens,
    getRowGroups,
    splitByScreen
  };
