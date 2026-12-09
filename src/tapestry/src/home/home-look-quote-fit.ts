// caps: none
// Tapestry (view): Home, desktop: the quote on a picture (the sync card's saying and its credit) is set so it fits
// its card. Laws: text that does not fit shrinks one step at a time down the five sizes (24, 15, 12) before it is cut
// with "…"; words keep 20 px from the card's top edge and from the card's ⋯ button; a big bottom-left curve lifts the
// caption off the foot (art/look-quote-place.ts) so every line starts on the 32 px margin. The caption is
// bottom-anchored, so a quote too long for the card grew upward out of it (5 px from the top, under the ⋯ button, 5
// lines of 24 px in a 216 px card). Runs on every placing (home-look-card-words.ts, the last of the fitting passes).
// fitPictureQuotes(parts): the rule over the cards of `parts`
// getFittedQuoteSize(size, look): the size alone (pure: the caller measures)
// Tested in Node: tapestry/test/home/home-look-quote-fit.test.js (the size; the rest runs in the gate's Obsidian).
const { getShrunkTitle } = require('../art/look-trim.ts');
const { getQuotePlace } = require('../art/look-quote-place.ts');

/** How near the card's top edge, and the ⋯ button, the quote's words may come, px (laws: 20 px clear of edges). */
const QUOTE_ROOM = 20;
const MEASURING = 'wh-l2-measuring';

type Box = { x: number; y: number; w: number; h: number };
/** What the fit asks of a quote at a size: where its lines are (the card's px), whether the clamp cut it, and the ⋯
 *  button's box (null when the card has none). */
type QuoteLook = { getLines: () => Box[]; isCut: () => boolean; button: Box | null };

/** @returns the space between two boxes, below zero when they overlap */
function getGap(first: Box, second: Box): number {
  const across = Math.max(second.x - (first.x + first.w), first.x - (second.x + second.w)),
    down = Math.max(second.y - (first.y + first.h), first.y - (second.y + second.h));
  return Math.max(across, down);
}

/** @returns true when the quote is whole and keeps QUOTE_ROOM from the card's top and from the ⋯ button */
function isQuoteFit(look: QuoteLook): boolean {
  if (look.isCut()) return false;
  const lines = look.getLines();
  if (lines.some((line) => line.y < QUOTE_ROOM)) return false;
  return !look.button || lines.every((line) => getGap(line, look.button as Box) >= QUOTE_ROOM);
}

/** @param size the quote's own size, px
 *  @param look the quote as measured at a size: `setSize(size)` puts it at that size first
 *  @returns the size to set: the quote's own when it fits, else the next of the five sizes that does; 12 when none */
function getFittedQuoteSize(size: number, look: QuoteLook & { setSize: (size: number) => void }): number {
  return getShrunkTitle(size, (candidate: number) => {
    look.setSize(candidate);
    return isQuoteFit(look);
  });
}

/** One quote of a placed card: its lines in the card's px (the card's enter animation may scale it: taken back out). */
function getLineBoxes(quote: HTMLElement, part: HTMLElement): Box[] {
  const frame = part.getBoundingClientRect(),
    scale = frame.width / part.offsetWidth || 1,
    range = document.createRange();
  range.selectNodeContents(quote);
  return Array.from(range.getClientRects())
    .filter((rect) => rect.width && rect.height)
    .map((rect) => ({
      x: (rect.left - frame.left) / scale,
      y: (rect.top - frame.top) / scale,
      w: rect.width / scale,
      h: rect.height / scale
    }));
}

/** The caption's foot for the card's bottom-left curve (the css reads --wh-l2-quote-foot). */
function setQuoteFoot(part: HTMLElement): void {
  const radius = parseFloat(getComputedStyle(part).borderBottomLeftRadius) || 0;
  part.style.setProperty('--wh-l2-quote-foot', getQuotePlace(radius).foot + 'px');
}

/** Fits one card's quote. */
function fitPictureQuote(part: HTMLElement): void {
  const [quote] = Array.from<HTMLElement>(part.querySelectorAll('.wh-pic-quote q'));
  if (!quote || !part.offsetHeight) return;
  quote.style.removeProperty('font-size');
  setQuoteFoot(part);
  const artButton = part.querySelector<HTMLElement>(':scope > .wh-l2-artbtn');
  const button =
    artButton && artButton.offsetWidth
      ? { x: artButton.offsetLeft, y: artButton.offsetTop, w: artButton.offsetWidth, h: artButton.offsetHeight }
      : null;
  const size = parseFloat(getComputedStyle(quote).fontSize) || 0;
  part.classList.add(MEASURING); // (no animation while measuring: the lines are where they rest)
  try {
    const fitted = getFittedQuoteSize(size, {
      button,
      getLines: () => getLineBoxes(quote, part),
      isCut: () => quote.scrollHeight > quote.clientHeight + 1,
      setSize: (chosen) => quote.style.setProperty('font-size', chosen + 'px')
    });
    if (fitted === size) quote.style.removeProperty('font-size');
  } finally {
    part.classList.remove(MEASURING);
  }
}

/** True for a slot whose card carries a quote on its picture: every placing writes that quote's own size again, so
 *  the slot is fitted on every placing, not only when its size changed. */
function getHasPictureQuote(item: { el?: { querySelector?: (selector: string) => unknown } }): boolean {
  return !!item.el?.querySelector?.('.wh-pic-quote q');
}

/** The rule over the cards of `parts` that carry a quote on their picture. */
function fitPictureQuotes(parts: Array<{ el: HTMLElement }>): void {
  for (const item of parts) if (item.el) fitPictureQuote(item.el);
}

if (typeof module !== 'undefined')
  module.exports = { fitPictureQuotes, getFittedQuoteSize, getHasPictureQuote, isQuoteFit, QUOTE_ROOM };
