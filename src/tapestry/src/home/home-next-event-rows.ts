// caps: none
// Tapestry (view): Home, the Next event card's rows: under the detail text, one event per row on one line (the time or
// day dim, the name in ink), up to three (a list in a card shows three rows at most), the events that follow the
// card's title (calendar-zone-map.ts `events`: { when, title }). The phone draws them as its recap rows ("Since you
// last looked", home-phone-rows.css: the kind in mute, the name in ink, 44 px tall); the desktop gets its own compact
// rows (home-next-event-rows.css). A row that does not fit is left out (never overflow, never grow the card, never
// shrink type): the card shows 3, 2, 1 or no rows. A row fits when the rows end clear of the button row, the button
// row stays where it was, and the title has not been pushed up past its header (a card whose words sit low grows
// upward). With no events the card looks as it did. Mixed into the Home view.
// drawNextEventRows(card, events): the rows block, a direct child of the card (so the clear-of-curves pass moves it as
//   one block), out of the flow until fitted; null when there are no events
// hasRoomForRows(state): the pure test of one candidate count (numbers measured from the card, in px)
// getFittingText(full, fits): a name cut with an ellipsis to the width it has (the cut is made here, not by css)
// holdNextEventRows(parts) / fitNextEventRows(parts) / fitNextEventRowsIn(card, isPhone): hide the rows before the
//   cards are measured / show the most rows that fit (desktop: after the button lines, home-look-refit.ts; phone: after
//   the cards are fitted, home-phone-card.ts)
// Tested in Node: tapestry/test/home/home-next-event-rows.test.js.

import type { HomeRestPartState } from './home-view-state';
const ROW_LIMIT = 3;
/** The room kept between the last row and the button row, the button row's own top padding included: one gap of the
 * scale on the desktop (20 px); on the phone the row's 16 px padding, as under the recap rows. */
const CLEAR = { desktop: 20, phone: 16 };
/** The room kept between the header and a title that the rows pushed up (the phone's words sit low). */
const HEADER_GAP = { desktop: 20, phone: 28 };
const TOLERANCE = 0.5;
const ELLIPSIS = '…';
const HALF = 2;
const CARD_SELECTOR = ':scope > .wh-l2-card[data-l2="next"]';
const ROWS = ':scope > .wh-next-rows';
const ROWS_IN_CARD = '.wh-l2-card[data-l2="next"] > .wh-next-rows';
const BUTTON_ROW = ':scope > .wh-push';
const HEADER = ':scope > .wh-ph-post-head, :scope > .wh-card-head';
const TITLE = ':scope > .wh-card-title, :scope > .wh-card-quote';

type EventRow = { when: string; title: string };
type RoomState = {
  rowsBottom: number;
  pushTop: number;
  restPushTop: number;
  titleTop: number;
  restTitleTop: number;
  ceiling: number;
  clear: number;
};

/** True when the rows as drawn have room: they end `clear` px above the button row, the button row has not moved down,
 * and the title is still where it was or at least at the ceiling (the header's foot and its gap). */
function hasRoomForRows(state: RoomState): boolean {
  const isPushHeld = state.pushTop <= state.restPushTop + TOLERANCE,
    isClear = state.rowsBottom + state.clear <= state.pushTop + TOLERANCE,
    isTitleLow = state.titleTop >= Math.min(state.restTitleTop, state.ceiling) - TOLERANCE;
  return isPushHeld && isClear && isTitleLow;
}

/** The longest start of `full` that `fits` once an ellipsis ends it ("Fake dentist, ch…"); `full` itself when it fits.
 * Cut here, not by css, so the words the clear-of-curves pass measures are the words a reader sees. */
function getFittingText(full: string, fits: (text: string) => boolean): string {
  if (fits(full)) return full;
  let low = 0,
    high = full.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / HALF);
    if (fits(full.slice(0, middle).trimEnd() + ELLIPSIS)) low = middle;
    else high = middle - 1;
  }
  return full.slice(0, low).trimEnd() + ELLIPSIS;
}

/** The rows block of the card, or null when there is nothing to list. The classes of the phone's recap rows ride with
 * ours, so the phone draws the same rows ("Since you last looked") and the desktop's css does not see them. */
function drawNextEventRows(card: any, events: EventRow[] | undefined): any {
  const listed = (events || []).slice(0, ROW_LIMIT);
  if (!listed.length) return null;
  const rows = card.createDiv({ cls: 'wh-next-rows wh-ph-rows', attr: { role: 'list' } });
  rows.style.display = 'none'; // (out of the flow until fitted: the button lines are measured without the rows)
  for (const event of listed) {
    const row = rows.createDiv({ cls: 'wh-next-row wh-ph-row', attr: { role: 'listitem' } });
    row.createSpan({ cls: 'wh-next-when wh-ph-row-kind', text: event.when });
    row.createSpan({ cls: 'wh-next-name wh-ph-row-name', text: event.title });
  }
  return rows;
}

/** Every row hidden: the card is measured as it was before it had rows. */
function hideNextEventRows(card: any): void {
  const block = card.querySelector(ROWS);
  if (block) block.style.display = 'none';
}

/** The first `count` rows shown, the others out of the flow. */
function showFirstRows(items: any[], count: number): void {
  items.forEach((item, index) => {
    const { style } = item;
    style.display = index < count ? '' : 'none';
    item.classList.toggle('wh-next-row-end', index === count - 1);
  });
}

type Probe = {
  push: any;
  title: any;
  items: any[];
  rest: { pushTop: number; titleTop: number };
  ceiling: number;
  clear: number;
};

/** The card as it is with no rows (the rows block is left hidden): where its button row and title rest, and the room
 * the rows must keep (the header's foot and its gap; the gap above the button row, less the row's own top padding). */
function getRestProbe(card: any, isPhone: boolean): Probe {
  const block = card.querySelector(ROWS),
    push = card.querySelector(BUTTON_ROW),
    title = card.querySelector(TITLE),
    header = card.querySelector(HEADER),
    kind = isPhone ? 'phone' : 'desktop';
  block.style.display = 'none';
  return {
    push,
    title,
    items: Array.from(block.children),
    rest: { pushTop: push.offsetTop, titleTop: title ? title.offsetTop : 0 },
    ceiling: (header ? header.offsetTop + header.offsetHeight : 0) + HEADER_GAP[kind],
    clear: CLEAR[kind] - (parseFloat(getComputedStyle(push).paddingTop) || 0)
  };
}

/** Shows the most rows (from the first) that have room, the rest out of the flow; returns how many (0: none). */
function showRowsThatFit({ push, title, items, rest, ceiling, clear }: Probe): number {
  for (let count = items.length; count > 0; count--) {
    showFirstRows(items, count);
    const last = items[count - 1];
    const isRoomy = hasRoomForRows({
      rowsBottom: last.offsetTop + last.offsetHeight,
      pushTop: push.offsetTop,
      restPushTop: rest.pushTop,
      titleTop: title ? title.offsetTop : 0,
      restTitleTop: rest.titleTop,
      ceiling,
      clear
    });
    if (isRoomy) return count;
  }
  return 0;
}

interface HomeNextEventRows extends HomeRestPartState {}
class HomeNextEventRows {
  // The rows of these slots out of the flow, before the cards are measured again (the button lines rest without them).
  holdNextEventRows(parts: any[]) {
    for (const item of parts) {
      const card = item.el && item.el.querySelector(CARD_SELECTOR);
      if (card) hideNextEventRows(card);
    }
  }

  // The cards of these slots that carry rows, fitted: after the button lines of the row are final.
  fitNextEventRows(parts: any[]) {
    for (const item of parts) {
      const card = item.el && item.el.querySelector(CARD_SELECTOR);
      if (!card) continue;
      this.fitNextEventRowsIn(card, !!this.isLookPhone());
      this.cutNextEventNames(card);
      this.clearNextEventRows(item);
      this.cutNextEventNames(card); // (the block may have moved in from a curve: its room is another one)
    }
  }

  // A name that is longer than its row is cut with an ellipsis, on its one line (a desktop row; the phone's recap rows
  // do the same in css). The full name is put back first, so a wider card gets its name whole again.
  cutNextEventNames(card: any) {
    const block = card.querySelector(ROWS);
    if (!block || block.style.display === 'none') return;
    for (const name of Array.from<any>(block.querySelectorAll('.wh-next-name'))) {
      const full = name.dataset.full ?? name.textContent ?? '';
      name.dataset.full = full;
      name.removeAttribute('title');
      const isFitting = (text: string) => {
        name.textContent = text;
        return name.scrollWidth <= name.clientWidth;
      };
      const shown = getFittingText(full, isFitting);
      name.textContent = shown;
      if (shown !== full) name.setAttribute('title', full);
    }
  }

  // One card: the most rows (from the first) that have room are shown, the rest go; none: the whole block goes. Nothing
  // to measure when the card is not laid out (the view is hidden): the next placement does it.
  fitNextEventRowsIn(card: any, isPhone: boolean) {
    const block = card.querySelector(ROWS);
    if (!block || !card.querySelector(BUTTON_ROW) || !card.clientHeight) return;
    const probe = getRestProbe(card, isPhone);
    block.style.display = '';
    const fit = showRowsThatFit(probe);
    if (!fit) block.style.display = 'none';
  }

  // The rows block 20 px off every curve of its card, as every other block of words is (home-look-clear.ts): the shift
  // is measured now that the rows are in the flow (they were out of it while the cards were cleared).
  clearNextEventRows(item: any) {
    const block = item.el.querySelector(ROWS_IN_CARD);
    if (!block || block.style.display === 'none' || !this.clearLookPart) return;
    item.el.classList.add('wh-l2-measuring'); // (no animation while measuring: the boxes are where they rest)
    try {
      this.clearLookPart(item);
    } finally {
      item.el.classList.remove('wh-l2-measuring');
    }
  }
}

if (typeof module !== 'undefined')
  module.exports = {
    HomeNextEventRows,
    drawNextEventRows,
    hideNextEventRows,
    hasRoomForRows,
    getFittingText,
    ROW_LIMIT
  };
