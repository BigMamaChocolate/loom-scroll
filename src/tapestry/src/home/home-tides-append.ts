// caps: none
/* eslint-disable local/function-verb-name --
   every method of this mixin starts with `tide` so no name collides with another slice of the Home view. */
// Tapestry (view): Home: a new tide is added under the old ones; nothing already drawn is redrawn (scroll speed-up).
// isTideAppend(was, now) is true only when the new list is the old one with more cards after it. Then tideAppend()
// plans
// every row as tideDraw does, makes sections only for the rows that have none yet, fills them, places only their slots
// and runs the between-rows pass once. The old sections keep their elements, their slots and their places.
// Tested in Node: tapestry/test/home/home-tides-append.test.js.

const { getTideRowHeight } = require('./home-tides-keep.ts');

type Stamped = { id: string; stamp?: unknown };

/** Whether `now` is `was` (same ids and stamps, in order) with more cards after it; an empty `was` is not an append. */
function isTideAppend(was: Stamped[], now: Stamped[]): boolean {
  if (!was.length || now.length <= was.length) return false;
  return was.every((card, index) => card.id === now[index].id && card.stamp === now[index].stamp);
}

/**
 * Whether `now` is `was` with more cards after it, where the only cards of `was` that changed are ones no row shows
 * (`drawn`: the ids held on the page). The mapper deals the unseen cards again when a tide comes, so a plain
 * isTideAppend failed about one time in six and the whole feed was drawn again: 400 ms in the middle of a scroll.
 */
function isTideGrowth(was: Stamped[], now: Stamped[], drawn: Set<string>): boolean {
  if (!was.length || now.length <= was.length) return false;
  return isHeldAlike(was, now, drawn);
}

/** Whether every card of `was` is the same card in `now` at its place, or one no row shows swapped for another such. */
function isHeldAlike(was: Stamped[], now: Stamped[], drawn: Set<string>): boolean {
  return was.every((card, index) => {
    const next = now[index];
    if (card.id === next.id && card.stamp === next.stamp) return true;
    return !drawn.has(card.id) && !drawn.has(next.id);
  });
}

/**
 * Whether `now` has as many cards as `was` and the only ones that changed are ones no row shows. The channel's
 * `settle` refresh sends such a list (one unseen card with a new stamp): the sleeping rows take the new plan, as for a
 * growth, and nothing on the page is drawn again.
 */
function isTideSwap(was: Stamped[], now: Stamped[], drawn: Set<string>): boolean {
  return !!was.length && now.length === was.length && isHeldAlike(was, now, drawn);
}

type PlanRow = { key: string; parts: Array<{ id: string; source?: { cardId?: string } }> };

/** A row's parts and their cards as one string: two plans of a row with the same string draw the same row. */
const getRowCards = (row: PlanRow): string =>
  row.parts.map((part) => part.id + ':' + ((part.source && part.source.cardId) || '')).join('|');

/** The tide a row belongs to, from its key ("tide12-..."); '' for a row of no tide. */
const getRowTide = (key: string): string => (/^tide(\d+)/.exec(key) || ['', ''])[1];

/** Whether the view can add its channel's new list (view.tideList) under the rows it has, `was` being the old list. */
const canTideGrow = (view: any, was: Stamped[]): boolean =>
  !!view.tideSections && isTideGrowth(was, view.tideList || [], view.tideDrawnIds?.() || new Set());

/** Whether `now` is `was` card for card (same ids and stamps, in order); two empty lists are not "the same". */
function isTideSame(was: Stamped[], now: Stamped[]): boolean {
  if (!was.length || now.length !== was.length) return false;
  return was.every((card, index) => card.id === now[index].id && card.stamp === now[index].stamp);
}

/**
 * What the page does with its channel's new list (view.tideList), `was` being the old one: 'same' = nothing (the
 * channel's `settle` refresh sends the list the page already shows, and drawing the whole feed again for it cost about
 * 280 ms on every open), 'grow' = add the new rows under the old ones (tideAppend; also when only cards no row shows
 * changed: the sleeping rows take the new plan), 'draw' = draw the feed again.
 */
function getTideChange(view: any, was: Stamped[]): 'same' | 'grow' | 'draw' {
  if (!view.tideSections || view.tagEmptyChanged?.()) return 'draw';
  const now: Stamped[] = view.tideList || [];
  if (isTideSame(was, now)) return 'same';
  return canTideGrow(view, was) || isTideSwap(was, now, view.tideDrawnIds?.() || new Set()) ? 'grow' : 'draw';
}

class HomeTidesAppend {
  [member: string]: any;

  // The ids of the cards the page holds in place: every card of a tide that has a row drawn (its sleeping rows too,
  // since a tide's rows are planned together).
  tideDrawnIds(): Set<string> {
    const entries: any[] = [...(this.tideSections || new Map()).values()],
      awake = new Set(entries.filter((entry) => entry.isAwake).map((entry) => getRowTide(entry.key)));
    const held = entries.filter((entry) => awake.has(getRowTide(entry.key))),
      ids = held.flatMap((entry) => entry.row.parts).map((part) => part.source && part.source.cardId);
    return new Set(ids.filter(Boolean));
  }

  // A sleeping row holds no slots, so it takes the new plan's row of its key: the cards under it may have been dealt
  // again while nobody saw them. A changed one forgets its marks and, on the board, is as tall as its new plan.
  tideSwapAsleep(rows: any[]) {
    for (const row of rows) {
      const entry = this.tideSections.get(row.key);
      if (!entry || entry.isAwake || getRowCards(entry.row) === getRowCards(row)) continue;
      entry.row = row;
      this.tideMarks?.delete(row.key);
      if (this.layout === 'look') entry.section.style.height = getTideRowHeight(row) + 'px';
    }
  }

  // A new row that is not the page's last (a tide dealt again has other rows) sits before the old row that follows it.
  tideSeatNew(rows: any[], entries: any[]) {
    const fresh = new Set(entries.map((entry) => entry.key));
    rows.forEach((row, index) => {
      if (!fresh.has(row.key)) return;
      const after = rows.slice(index + 1).find((each) => !fresh.has(each.key) && this.tideSections.has(each.key));
      if (after)
        this.feedEl.insertBefore(this.tideSections.get(row.key).section, this.tideSections.get(after.key).section);
    });
  }

  // The channel grew at its end: add the new rows under the old ones.
  tideAppend() {
    const { cards, rows } = this.tidePlan(this.tideDrawnW === undefined ? this.tideWidth() : this.tideDrawnW),
      known = this.tideSections,
      drawn = this.tideDrawnIds(),
      keys = new Set(rows.map((row) => row.key));
    // (the end card of a short list goes when more cards came)
    for (const [key, entry] of [...known]) {
      if (keys.has(key)) continue;
      entry.section.remove();
      known.delete(key);
    }
    this.tideSyncParts();
    this.tideSwapAsleep(rows); // (rows nobody sees take the new plan: the unseen cards may have been dealt again)
    const fresh = rows.filter((row) => !known.has(row.key));
    // (a row drawn already keeps its own plan object, so the slots and the plan stay one thing)
    this.tideRows = rows.map((row) => (known.has(row.key) ? known.get(row.key).row : row));
    // (a card the page holds keeps the object it was drawn from; any other is known as it is now)
    for (const card of cards) if (!this.lookCards.has(card.id) || !drawn.has(card.id)) this.tideKnow(card);
    const entries = fresh.map((row) => this.tideMakeRow(this.feedEl, row));
    this.tideSeatNew(rows, entries);
    const filled = this.tideAppendFill(entries);
    this.tidePlaceNew(filled.flatMap((entry) => entry.items));
    this.tideMark();
    this.tideReport(this.tideRowsCards(filled.map((entry) => entry.row)));
    this.tideCheck();
    this.tideWindowObserve?.(); // (the new sections join the observed ones)
    this.tideWarm?.(); // (the boards of the tides after these are laid out in idle time: home-tides-warm.ts)
  }

  // Fill the new rows that meet the viewport now (a reader at the page's end sees them at once); the others join the
  // wake queue and are filled one per frame, as the window wakes rows (home-tides-window.ts), so one tide never costs
  // one long frame. Returns the entries filled.
  tideAppendFill(entries: any[]): any[] {
    const view = this.tideWindowView?.(),
      rows = view ? this.tideHeightsRead() : [],
      touching = new Set(
        rows.filter((row) => view && row.top + row.h >= view.top && row.top <= view.top + view.h).map((row) => row.key)
      ),
      isAll = !view,
      now = entries.filter((entry) => isAll || touching.has(entry.key)),
      later = entries.filter((entry) => !now.includes(entry));
    for (const entry of now) this.tideFillRow(entry);
    this.tideWakeQueue = (this.tideWakeQueue || []).concat(later.map((entry) => entry.key));
    this.tideWakeNext?.();
    return now;
  }
}

if (typeof module !== 'undefined')
  module.exports = { HomeTidesAppend, isTideAppend, isTideGrowth, isTideSame, canTideGrow, getTideChange };
