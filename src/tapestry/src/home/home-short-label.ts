// caps: none
// Tapestry (view): Home, rule 13 (by FIT): in a desktop card an "Open ..." button label that cannot keep its side
// padding in the one button row reads as its verb ("Open note" reads "Open"); the full words stay as the button's title
// and aria-label. A row where the full label fits keeps it. The person circle must also keep 20 px clear of its curve.
// The row is measured in the live page with the full labels in and the buttons at their natural size. Not for the phone
// or the settings sample cards.
//   getShortLabel(label, isFit) -> the label to show
//   isRowFit({ contentWidth, room }) -> true / false, or null when the row is not laid out
//   getCircleRoom({ diameter, top, bottom }) -> the width a row has inside a circle, 20 px clear of the curve
//   setShortLabels(article) -> sets (or restores) the labels of the card's buttons
//   setShortLabelsOf(articles) -> the same for many cards, their layout reads together (no read between writes)
// Tested in Node: tapestry/test/home/home-short-label.test.js.

const PILL_SIDE_PADDING = 16; // (px: the standard pill's side padding; the css gives the pill this, never less)
const CIRCLE_CLEAR = 20; // (px: a circle's row stays this far from the curve)

const BOTH_SIDES = 2; // (a diameter is two radii; a chord has two ends)
const OPEN_LABEL = /^Open\s+\S/;

/** @returns {string} the verb alone for an "Open ..." label when the row does not fit, else the label itself */
function getShortLabel(label: string, isFit: boolean): string {
  return !isFit && OPEN_LABEL.test(label) ? label.split(/\s+/)[0] : label;
}

/** @returns {boolean | null} whether the row's buttons fit its room; null when nothing is laid out (no width) */
function isRowFit({ contentWidth, room }: { contentWidth: number; room: number }): boolean | null {
  if (contentWidth <= 0) return null;
  return contentWidth <= room;
}

/** @returns {number} the width of a row inside a circle: its chord at the row's farthest edge, less the clear */
function getCircleRoom({ diameter, top, bottom }: { diameter: number; top: number; bottom: number }): number {
  const radius = diameter / BOTH_SIDES,
    offset = Math.max(Math.abs(top - radius), Math.abs(bottom - radius));
  if (offset >= radius) return 0;
  const chord = Math.floor(BOTH_SIDES * Math.sqrt(radius * radius - offset * offset));
  return Math.max(0, chord - BOTH_SIDES * CIRCLE_CLEAR);
}

/** The width the row's buttons take side by side at their natural size (flex none, no wrap): the styles it needs. */
function setRowNatural(row: any, buttons: any[]) {
  const saved = {
    wrap: row.style.flexWrap,
    justify: row.style.justifyContent,
    flexes: buttons.map((button) => button.style.flex)
  };
  Object.assign(row.style, { flexWrap: 'nowrap', justifyContent: 'flex-start' });
  for (const button of buttons) Object.assign(button.style, { flex: 'none' });
  return saved;
}

/** The row and its buttons as they were before setRowNatural. */
function setRowBack(row: any, buttons: any[], saved: { wrap: string; justify: string; flexes: string[] }) {
  buttons.forEach((button, index) => Object.assign(button.style, { flex: saved.flexes[index] ?? '' }));
  Object.assign(row.style, { flexWrap: saved.wrap ?? '', justifyContent: saved.justify ?? '' });
}

/** The width the buttons take side by side, measured now (the row is at its natural size). */
function readRowContentWidth(buttons: any[]): number {
  const first = buttons[0].getBoundingClientRect(),
    last = buttons[buttons.length - 1].getBoundingClientRect();
  return last.right - first.left;
}

/** The width inside the row's own padding (the leaf card's row keeps 36 px clear on its right). */
function getInnerWidth(row: any): number {
  const style = typeof getComputedStyle === 'function' ? getComputedStyle(row) : null;
  return row.clientWidth - (style ? (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0) : 0);
}

/** The room a row has: its inner width, or in the person circle the chord of the circle at the row, 20 px clear. */
function getRoom(article: any, row: any): number {
  if (article.dataset?.l2 !== 'person') return getInnerWidth(row);
  const card = article.getBoundingClientRect(),
    box = row.getBoundingClientRect();
  return getCircleRoom({
    diameter: Math.min(card.width, card.height),
    top: box.top - card.top,
    bottom: box.bottom - card.top
  });
}

function setButtonWords(button: any, isFit: boolean) {
  const full = button.dataset.fullLabel || button.textContent || '',
    shown = getShortLabel(full, isFit);
  if (shown === full && !button.dataset.fullLabel) return; // (never shortened: nothing to restore)
  Object.assign(button.dataset, { fullLabel: full });
  Object.assign(button, { textContent: shown });
  if (shown === full) {
    button.removeAttribute('title');
    button.removeAttribute('aria-label');
  } else {
    button.setAttribute('title', full);
    button.setAttribute('aria-label', full);
  }
}

type RowJob = { article: any; row: any; buttons: any[]; all: any[]; saved?: any; room?: number };

/** Each button row of the cards reads short or full for the room it has now; the full words are kept on the button.
 *  The cards are done together, one row of each at a time (a card's rows are still read one after the other): the
 *  full labels of all the rows go in, then every room is read, then every row is made natural and its buttons read,
 *  then everything is put back and the short labels written: three passes of writes and reads for all the cards. */
function setShortLabelsOf(articles: any[]) {
  const perCard = articles.map((article) => {
    const rows: any[] = Array.from(article.querySelectorAll('.wh-actions'));
    return rows.map((row) => ({ article, row }));
  });
  const rounds = Math.max(0, ...perCard.map((rows) => rows.length));
  for (let round = 0; round < rounds; round++) {
    const jobs: RowJob[] = [];
    for (const rows of perCard) {
      const found = rows[round];
      if (!found) continue;
      const buttons = Array.from<any>(found.row.querySelectorAll('button.wh-btn')).filter(
        (button) => !button.classList.contains('wh-row-more')
      );
      if (buttons.length) jobs.push({ ...found, buttons, all: [] });
    }
    for (const job of jobs) for (const button of job.buttons) setButtonWords(button, true); // (full labels in)
    for (const job of jobs) {
      job.all = Array.from<any>(job.row.querySelectorAll('button.wh-btn'));
      job.room = getRoom(job.article, job.row);
    }
    for (const job of jobs) job.saved = setRowNatural(job.row, job.all);
    const widths = jobs.map((job) => readRowContentWidth(job.all));
    for (const job of jobs) setRowBack(job.row, job.all, job.saved);
    jobs.forEach((job, index) => {
      const isFit = isRowFit({ contentWidth: widths[index], room: job.room as number });
      if (isFit === false) for (const button of job.buttons) setButtonWords(button, false);
    });
  }
}

/** One card's button rows: the same, for a card by itself. */
function setShortLabels(article: any) {
  setShortLabelsOf([article]);
}

if (typeof module !== 'undefined')
  module.exports = {
    getShortLabel,
    setShortLabels,
    setShortLabelsOf,
    isRowFit,
    getCircleRoom,
    PILL_SIDE_PADDING,
    CIRCLE_CLEAR
  };
