// caps: none
// Tapestry (view, pure): Home: a sample card's title is never cut (user, 2026-11-18: "Smaller, never cut"). It wraps to
// two lines at the role's size; when it would take more, it drops to the one smaller title size the look already has
// (the 24 px title, look-tokens.ts) and wraps as far as it needs. Only a sample card asks for this; a real card keeps
// the shared title rule (two lines, then an ellipsis).
//   getSampleTitleSize(lines, size) -> the size in px for a title that takes `lines` lines at `size`
//   fitSampleCard(card, size) -> the same, measured on the real title element
//   fitSampleTitle(card, size, { getLines, isFit? }) -> sets the card's --wh-l2-title: `size` first, measured with
//     getLines(), then the smaller one when it ran past two lines or isFit() says the seat is too small
const { LOOK_NARROW_TITLE_SIZE } = require('../art/look-tokens.ts');

const MAX_LINES = 2;
/** A line is about this many times the font size when the browser says "normal". */
const NORMAL_LINE_HEIGHT = 1.2;
/** The inset every card keeps between its button row and its foot (px). */
const FOOT_INSET = 30;

const getSampleTitleSize = (lines: number, size: number): number => (lines > MAX_LINES ? LOOK_NARROW_TITLE_SIZE : size);

type StyledCard = { style: { setProperty(name: string, value: string): void } };
type Probe = { getLines: () => number; isFit?: () => boolean };

function fitSampleTitle(card: StyledCard, size: number, probe: Probe) {
  card.style.setProperty('--wh-l2-title', size + 'px');
  // (past two lines, or content that does not fit its fixed seat: the smaller size)
  const isFit = probe.isFit ? probe.isFit() : true,
    fitted = isFit ? getSampleTitleSize(probe.getLines(), size) : LOOK_NARROW_TITLE_SIZE;
  if (fitted !== size) card.style.setProperty('--wh-l2-title', fitted + 'px');
}

/** Whether a card element is a sample card. */
const isSampleCard = (card: any): boolean => !!card?.classList?.contains('wh-l2-sample');

/** Whether a title element sits in a sample card (the word trim leaves it whole). */
const isSampleTitle = (title: any): boolean => !!title.closest?.('.wh-l2-sample');

/** Whether a card's content fits its seat: the foot row (its buttons) ends above the card's foot inset, the same
 *  the other cards keep. */
function isSeatFit(card: any): boolean {
  const foot = card.querySelector('.wh-push');
  if (!foot) return true;
  // (a tall card pads its bottom to centre its words: the inset that counts is the usual foot inset at most)
  const padding = Math.min(parseFloat(getComputedStyle(card).paddingBottom) || 0, FOOT_INSET);
  return foot.getBoundingClientRect().bottom <= card.getBoundingClientRect().bottom - padding + 1;
}

/** A sample card fitted in place: its title measured in lines at `size`, then the smaller size when it ran past two
 *  lines or when the card's content does not fit its seat. The "Sample" stamp never moves: it is laid over the card's
 *  corner, out of the flow, so no sample has a special case. */
function fitSampleCard(card: any, size: number) {
  const title = card.querySelector('.wh-card-title');
  if (!title) return;
  const getLineHeight = (): number => {
    const style = getComputedStyle(title);
    return parseFloat(style.lineHeight) || parseFloat(style.fontSize) * NORMAL_LINE_HEIGHT || 1;
  };
  fitSampleTitle(card, size, {
    getLines: () => Math.round(title.getBoundingClientRect().height / getLineHeight()),
    isFit: () => isSeatFit(card)
  });
}

if (typeof module !== 'undefined')
  module.exports = { getSampleTitleSize, fitSampleTitle, fitSampleCard, isSampleCard, isSampleTitle };
