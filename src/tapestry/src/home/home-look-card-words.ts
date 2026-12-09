// caps: none
// Tapestry (view): Home, desktop cards: two rules about how a card's words are set once the card is placed and fitted.
// (1) A label never wraps while one line fits the card (the card's side padding is for the other words): "NEXT EVENT"
// stays on one line in a 226 px card (user, 2026-11-24). (2) A title that is cut with "…" first steps down the five
// text sizes (24, then 15, then 12), and is cut only when it still does not fit at the smallest (laws: text that does
// not fit shrinks one step at a time before it is cut). The phone runs a long title to a third line instead, so it is
// left alone here. Both run on every placing, called by home-look-word-edges.ts (the last of the fitting passes).
// fitLookCardWords(parts, isPhone): both rules over the cards of `parts`
// keepLabelsOnOneLine(part), shrinkTitles(titles): the two rules alone
// Many cards and titles are fitted together, a round of trials at a time: every card writes its next try, then all
// are read, so the page is laid out once per round, not once per title per try (art/look-trim.ts runProbes). The
// titles (and labels) of one card share its room, so those go one after the other.
// The sums are home-label-words.ts (getHeadWords) and art/look-trim.ts (getShrunkTitleSteps, getWordTrimSteps).
// Tested in Node on a made-up page whose measures are given: test/home/home-look-card-words.test.js.
const { getShrunkTitleSteps, getWordTrimSteps, probeSearch, readOnly, runProbes } = require('../art/look-trim.ts');
const { LABEL_RIGHT_MARGIN } = require('./home-label-words.ts');

/** A fit as probes (art/look-trim.ts): it yields a try, a write and a read, and is given what the read found. */
type Probes<Answer = void> = Generator<{ write: () => void; read: () => unknown }, Answer, any>;

/** A title floor of at least this many lines is the one that can have been cut to fewer. */
const MIN_FLOOR = 2;
const PHOTO_CARD = '.wh-pic';
/** A label box shorter than this many of its own line heights is on one line. */
const ONE_LINE_RATIO = 1.5;
/** How far, as a share of the font size, a title's glyphs may run past its box before a line counts as cut. */
const GLYPH_SLACK = 0.2;
/** Only a project cover's name (a tight line height) and the Now card's title (three lines at 24 px read 2 px past
 *  their box, which stepped a whole title down to 15 px) get that slack; every other title is judged to the pixel. */
const COVER_NAME = '.wh-l2-cover-name, .wh-l2-card[data-l2="now"]';

/** True for a desktop card that centres its words, the person circle: its label lane is the same on both sides, and
 *  widening it on the right moved its label off the middle by 5 px. The phone keeps its own way. */
const isCentredOnDesktop = (card: HTMLElement, isPhone: boolean): boolean =>
  !isPhone && /center/.test(getComputedStyle(card).textAlign);

/** The labels of one card: each on one line when one line fits (the card's margin kept on its right). */
function* keepCardLabels(card: HTMLElement, isPhone: boolean): Probes {
  if (yield readOnly(() => isCentredOnDesktop(card, isPhone))) return;
  for (const chip of Array.from<HTMLElement>(card.querySelectorAll('.wh-card-head .wh-chip'))) {
    const head = chip.parentElement;
    chip.style.removeProperty('white-space');
    head?.style.removeProperty('margin-right');
    const room = yield readOnly(() => ({
      height: chip.offsetHeight,
      padRight: parseFloat(getComputedStyle(card).paddingRight) || 0
    }));
    if (!room.height || !head) continue;
    // (the label's lane runs to the card's margin: the head takes back the side padding the other words keep. The
    // words still wrap inside that lane, so a label that does not fit cannot run out of the card)
    const extra = room.padRight - LABEL_RIGHT_MARGIN;
    if (extra <= 0) continue;
    head.style.setProperty('margin-right', -extra + 'px');
    const isOneLine = yield readOnly(() => {
      const lineHeight = parseFloat(getComputedStyle(chip).lineHeight) || chip.offsetHeight;
      return chip.offsetHeight < lineHeight * ONE_LINE_RATIO;
    });
    if (!isOneLine) head.style.removeProperty('margin-right');
  }
}

/** The labels of many parts at once: the cards in lockstep (a card's own labels one after the other). */
function keepLabelsOfParts(parts: HTMLElement[], isPhone: boolean): void {
  const cards = parts.flatMap((part) => {
    const card = part.querySelector<HTMLElement>(':scope > .wh-l2-card');
    return card ? [card] : [];
  });
  runProbes(
    cards,
    (card) => card,
    (card) => keepCardLabels(card, isPhone)
  );
}

/** A label that fits on one line (the card's margin kept on its right) is set on one line. */
function keepLabelsOnOneLine(part: HTMLElement, isPhone = false): void {
  keepLabelsOfParts([part], isPhone);
}

/** The next sizes down for a title that does not fit, one at a time, and the size left set on the title. `isFit` says
 *  that size was the last one tried and fitted (the smallest size is set without being tried). */
function* stepSizeDown(
  title: HTMLElement,
  size: number,
  fits: () => boolean
): Probes<{ size: number; isFit: boolean }> {
  let isFit = false,
    last = 0;
  const found = yield* probeSearch(getShrunkTitleSteps(size), (candidate) => ({
    write: () => title.style.setProperty('font-size', candidate + 'px'),
    read: () => {
      last = candidate;
      isFit = fits();
      return isFit;
    }
  }));
  title.style.setProperty('font-size', found + 'px');
  return { size: found, isFit: last === found && isFit };
}

/** A title the card fit cut to fewer lines than its floor (to make room) is tried again on the floor's lines, one size
 *  down at a time: "two lines, then it shrinks, then …" (numbers.md), so it shrinks before it loses a line (Since you
 *  looked ran to one 12 px line where 15 px on two lines fits). True when a size fits; else put back as it was. */
function* shrinkOnFloorLines(title: HTMLElement, isCut: () => boolean, size: number): Probes<boolean> {
  const card = title.closest<HTMLElement>('.wh-l2-card'),
    floor = Number(card?.dataset.floor) || 0,
    clamp = parseInt(title.style.getPropertyValue('-webkit-line-clamp'), 10) || 0;
  if (!card || floor < MIN_FLOOR || !clamp || clamp >= floor) return false;
  const isRoomy = () => !isCut() && card.scrollHeight <= card.clientHeight + 1;
  title.style.setProperty('-webkit-line-clamp', String(floor));
  const fitted = yield* stepSizeDown(title, size, isRoomy);
  // (a fit that was read at the size now set stands, so that size is not read again)
  if (fitted.isFit || (yield readOnly(isRoomy))) return true;
  title.style.removeProperty('font-size');
  title.style.setProperty('-webkit-line-clamp', String(clamp));
  return false;
}

/** One title's whole fit (see shrinkTitles) as probes. */
function* fitTitle(source: HTMLElement): Probes {
  const title = source;
  const full = title.dataset.full ?? title.textContent ?? '';
  title.style.removeProperty('font-size');
  if (!(yield readOnly(() => title.clientHeight))) return;
  // (a tight line height lets a glyph's box run a pixel or two past the last line: that is not a cut line, which
  // is a whole line, more than this slack)
  const slack = title.closest(COVER_NAME) ? GLYPH_SLACK : 0;
  const isCut = () =>
    title.scrollHeight >
    title.clientHeight + 1 + (slack ? (parseFloat(getComputedStyle(title).fontSize) || 0) * slack : 0);
  title.textContent = full;
  title.removeAttribute('title');
  const start = yield readOnly(() => ({ isCut: isCut(), size: parseFloat(getComputedStyle(title).fontSize) || 0 }));
  if (!start.isCut) return;
  if (yield* shrinkOnFloorLines(title, isCut, start.size)) return;
  const fitted = yield* stepSizeDown(title, start.size, () => !isCut());
  if (fitted.isFit || !(yield readOnly(isCut))) return;
  // (the whole title is cut at this size: its first try is known, so the search starts at the halving)
  const trimmed = yield* probeSearch(getWordTrimSteps(full, true), (candidate) => ({
    write: () => {
      title.textContent = candidate;
    },
    read: () => !isCut()
  }));
  title.textContent = trimmed;
  title.setAttribute('title', full);
}

/** One clamped title's trim to a whole word and "…" (see trimClampedTitles) as probes. */
function* trimTitle(source: HTMLElement): Probes {
  const title = source,
    full = title.dataset.full ?? '';
  const isCut = () => title.scrollHeight > title.clientHeight + 1;
  title.removeAttribute('title');
  if (!(yield readOnly(() => !!title.clientHeight && isCut()))) return;
  const result = yield* probeSearch(getWordTrimSteps(full), (candidate) => ({
    write: () => {
      title.textContent = candidate;
    },
    read: () => !isCut()
  }));
  title.textContent = result;
  if (result !== full) title.setAttribute('title', full);
}

/** The card a title belongs to: the titles of one card share its room, so they are fitted one after the other. */
const getTitleCard = (title: HTMLElement): unknown => title.closest?.('.wh-l2-card') ?? title;

/** Each title: its whole words at its own size; if that is cut, the next sizes down; if it is cut at the smallest too,
 *  its last whole word and "…" (the whole title stays in the element's `title`). The titles go in lockstep, a round of
 *  trials at a time, each as it would alone. */
function shrinkTitles(titles: HTMLElement[]): void {
  runProbes(titles, getTitleCard, fitTitle);
}

/** Each clamped title ends on a whole word and an ellipsis, not mid-word (css cuts at the character); a single word
 *  longer than its line stays whole and the css breaks it. The titles are trimmed together, a round of trials at a
 *  time; the titles of one card go one after the other. */
function trimClampedTitles(titles: HTMLElement[]): void {
  runProbes(titles, getTitleCard, trimTitle);
}

/** Both rules over the cards of `parts`; `isPhone`: the phone runs a long title to a third line (not shrunk). */
function fitLookCardWords(parts: Array<{ el: HTMLElement }>, isPhone: boolean): void {
  const shown = parts.filter((item) => item.el && item.el.offsetHeight).map((item) => item.el);
  keepLabelsOfParts(shown, isPhone);
  if (isPhone) return;
  const titles = shown.flatMap((part) => Array.from<HTMLElement>(part.querySelectorAll('.wh-card-title')));
  shrinkTitles(titles.filter((title) => !title.children.length && !title.closest(PHOTO_CARD)));
}

if (typeof module !== 'undefined')
  module.exports = { fitLookCardWords, keepLabelsOnOneLine, shrinkTitles, trimClampedTitles };
