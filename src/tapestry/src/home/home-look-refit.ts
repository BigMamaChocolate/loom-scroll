// caps: none
// Tapestry (view): Home: which slots need their text, clearance and words fitted again. Those passes measure with
// forced layouts, so a slot whose size is the one it was last fitted at is left alone (scroll speed-up). A new slot has
// no key yet, so it always counts as changed. The pick is pure: it reads only offsetWidth and offsetHeight.
// Tested in Node: tapestry/test/home/home-look-refit.test.js.

const { fitLookWords } = require('./home-look-words.ts');
const { fitPictureQuotes, getHasPictureQuote } = require('./home-look-quote-fit.ts');
const {
  WAITING,
  getLookFitStale,
  fitLookLater,
  getLookScreens,
  getPageFrame,
  setLookWaiting,
  splitByScreen
} = require('./home-look-fit-later.ts');

type Fitted = { el: { offsetWidth: number; offsetHeight: number }; fitKey?: string };

/** A slot's size as one string, the key its last fit is remembered by. */
function getLookFitKey(slotEl: Fitted['el']): string {
  return slotEl.offsetWidth + 'x' + slotEl.offsetHeight;
}

/** The items whose size differs from the one they were last fitted at (each is stamped with its new key). */
function pickLookChanged<Item extends Fitted>(items: Item[]): Item[] {
  const changed: Item[] = [];
  for (const item of items) {
    const key = getLookFitKey(item.el);
    if (item.fitKey === key) continue;
    item.fitKey = key;
    changed.push(item);
  }
  return changed;
}

/** A Sample card's slot (its title is fitted to two lines or shrunk, so its placing must be followed by a fit). */
const getIsSampleSlot = (item: Fitted): boolean => !!(item.el as any).querySelector?.('.wh-l2-sample');

/**
 * The slots to fit after a placing: the ones whose size changed, every Sample card and every card with a quote on its
 * picture. A placing writes the role's title size into each card again, which undoes the smaller size a Sample card's
 * fit chose (after Back a kept page showed a Sample title in four big lines); the same placing writes a picture quote's
 * own size again (24 px, 5 px from the card's top), so those are fitted on every placing too.
 */
function pickLookRefit<Item extends Fitted>(items: Item[]): Item[] {
  const changed = pickLookChanged(items);
  return [
    ...changed,
    ...items.filter((item) => !changed.includes(item) && (getIsSampleSlot(item) || getHasPictureQuote(item)))
  ];
}

/** The view's fitting passes over these slots: their ⋯ buttons, clearance, text and words. */
function fitLookSlots(view, { rows, isFlow }: { rows: any[]; isFlow: boolean }, slots: Fitted[]): void {
  view.placeCardArtButtons(rows, isFlow, slots);
  view.holdNextEventRows?.(slots); // (the Next event card's rows wait out of the flow: home-next-event-rows.ts)
  // (the desktop's quote on a picture shrinks to fit before the clearance reads its words; the phone keeps its own)
  if (!view.isLookPhone?.()) fitPictureQuotes(slots as any[]);
  view.keepLookClear(slots); // (one button line per foot, every block a margin off every curve: home-look-clear.ts)
  view.fitLookText(slots);
  view.hideLookButtons(slots); // (after the words are fitted, so the buttons are measured where they rest)
  fitLookWords(slots); // (the fixed word of a word card shrinks to its lane: home-look-words.ts)
}

/** The passes that meet the slots' lines once each slot is fitted: the button lines of a row (each placing sets the
 * cards' padding again, so side-by-side lines meet again: home-look-clear.ts alignRowButtonLines), the tags, titles and
 * first body lines (home-look-word-lines.ts), stacked Motif cards' word edges (home-look-word-edges.ts), and last the
 * Next event card's rows that fit above its final button line (home-next-event-rows.ts). */
function alignLookSlots(view, parts: Fitted[]): void {
  // (first: words a curve pushed in from the left stand lower, below it, where that clears them, so the lines of the
  // row meet the lowered label: home-look-drop.ts)
  view.dropRowWords?.(parts);
  view.alignRowButtonLines?.(parts);
  view.alignRowWordLines?.(parts);
  view.alignRowWordEdges?.(parts);
  view.fitNextEventRows?.(parts);
  // (last of the word passes: a "Sample" stamp placed before them (placeCardArtButtons) read where the words stood
  // then, and the passes above moved them: on the "Still open?" card the stamp took the top left over the label)
  view.placeSamplePills?.(parts);
}

type FitJob = { rows: any[]; isFlow: boolean; parts: Fitted[]; canWait?: boolean; screens?: any[]; frame?: any };

/**
 * Fit only the slots of `parts` whose size changed. With `canWait` (the page's own placing, on the board) the changed
 * slots off screen are fitted in the frames after, row by row (home-look-fit-later.ts); `screens` and `frame` are for
 * the tests.
 */
function fitLookChanged(view, job: FitJob): void {
  const { rows, isFlow, parts } = job,
    isStale = getLookFitStale(view, !!job.canWait), // (the page's own placing ends the old loop of waiting rows)
    changed = pickLookRefit(parts),
    screens = isFlow ? undefined : job.screens || (job.canWait ? getLookScreens(view) : undefined),
    { now, later } = splitByScreen(changed, screens);
  view.holdNextEventRows?.(parts); // (the button lines of the whole row are measured without Next event's rows)
  if (now.length) fitLookSlots(view, job, now);
  // (every row, not only the changed: each placing sets the cards' padding again, so side-by-side button lines meet
  // again: home-look-clear.ts alignRowButtonLines)
  alignLookSlots(view, parts);
  // (every glyph, not only the changed: a glyph is drawn again on every placing, and the words may have moved; each
  // line-art glyph 20 px clear of its words: home-glyph-clear.ts. A waiting slot's glyph is cleared with its words.)
  const waiting = new Set(later);
  view.keepGlyphsClear?.(later.length ? parts.filter((item) => !waiting.has(item)) : parts);
  if (!later.length) return;
  // (a waiting card says so on itself, so the box check can wait for it: dev/tools/home-box-check-page.js)
  for (const item of later) (item.el as any).setAttribute?.(WAITING, '');
  setLookWaiting(view, later);
  const fitRow = (row: Fitted[]) => {
    setLookWaiting(view, row, true);
    fitLookSlots(view, { rows, isFlow }, row);
    alignLookSlots(view, row);
    view.keepGlyphsClear?.(row);
    for (const item of row) (item.el as any).removeAttribute?.(WAITING);
  };
  fitLookLater(later, fitRow, { ...(job.frame || getPageFrame(view)), isStale });
}

/**
 * One board slot whose content changed (its picture was dropped) placed and fitted again by itself, with its row's
 * button line and glyphs; the page is not placed (that cost about 50 ms a picture in the middle of a scroll). A tide
 * slot is placed by the tides, a slot of today from the plan of the last placing (view.lookPlan). False when the slot
 * cannot be done alone: a column or the phone (a slot's height moves the ones under it), a slot the page or the plan
 * does not hold. The caller then places the page.
 */
function fitLookSlot(view, slot: unknown): boolean {
  if (view.layout !== 'look') return false;
  const parts: any[] = view.lookParts || [],
    item = parts.find((each) => each.el === slot);
  if (!item) return false;
  const plan = view.lookPlan,
    row = item.isTide || !plan ? undefined : plan.rows.find((each) => each.key === item.row),
    placed = row && row.parts.find((each) => each.id === item.part.id);
  if (!item.isTide && !placed) return false;
  if (item.isTide) view.tidePlaceItem(item, view.tideWidth(), false);
  else view.placeLookPart(item, placed, plan.total);
  item.fitKey = undefined; // (the same size, other content: it is fitted again)
  fitLookChanged(view, { rows: row ? [row] : [], isFlow: false, parts: parts.filter((each) => each.row === item.row) });
  return true;
}

if (typeof module !== 'undefined')
  module.exports = { fitLookChanged, fitLookSlot, getLookFitKey, pickLookChanged, pickLookRefit };
