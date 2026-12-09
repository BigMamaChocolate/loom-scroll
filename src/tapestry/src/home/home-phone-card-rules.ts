// caps: none
// Tapestry (view): Home, the phone card template's pure decisions (design laws, phone page, 2026-11-09). Every phone
// card has the same slots: pill, title, one body block (and one 13 px mute line under it), one button row at the foot.
// Two heights for a part of a Runner Motif, here and nowhere else (they reach the css as one pair of variables):
// standard 300 and tall 440 for a card on its picture or a media card. Every other phone card is the one main height
// (home-phone-main-card-rules.ts). The title is 24 px up to two lines; a third line makes it 20 px, up to
// three, and it is never cut with an ellipsis. The body is the lines that fit. The button row is one solid button, at
// most one outline, then "..." holding Later, Never and the rest. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/home/home-phone-card-rules.test.js.

/** The two card heights in px. */
const PHONE_CARD_H = { standard: 300, tall: 440 } as const;

const TITLE_BIG = 24;
const TITLE_SMALL = 15;
const TITLE_BIG_LINES = 2;
const TITLE_SMALL_LINES = 3;
const BODY_LINE_H = 22.5; // (15 px at 1.5)
const BODY_MAX_LINES = 3;
const ROUNDING = 1; // (offsets are whole px: three lines measured as 67 still hold three lines of 22.5)
const MUTE_JOIN = ' · ';
const MENU_GAP = 4;

type Fit = { size: number; maxLines: number };
type Button = { width: number; isQuiet: boolean };
type Split = { main: number; alt: number; menu: number[] };

/** The two heights as the one pair of css variables the phone feed carries (the css spells them --tp-). */
function getCardSizeVars(): Record<string, string> {
  return { '--wh-ph-card-h': PHONE_CARD_H.standard + 'px', '--wh-ph-tall-h': PHONE_CARD_H.tall + 'px' };
}

/** A card on its picture and a media card are tall, every other card is standard. Both are the one main height on the
 *  phone (B2, user, 2026-11-18: every card that is not a text box is the same exact height:
 *  home-phone-main-card-rules.ts); the kind is only a hook for the picture's layout. An empty-state card is no
 *  exception: it is drawn at that height too. */
function getCardHeightKind({ isArted, isMedia }: { isArted: boolean; isMedia: boolean }): 'standard' | 'tall' {
  return isArted || isMedia ? 'tall' : 'standard';
}

/** A card of only a pill and an empty line: no title, no list rows, no button. */
function isEmptyCard({
  hasTitle,
  hasButtons,
  hasRows
}: {
  hasTitle: boolean;
  hasButtons: boolean;
  hasRows: boolean;
}): boolean {
  return !hasTitle && !hasButtons && !hasRows;
}

/** The title's size from the lines it needs at 24 px: up to two keep 24; a third makes it 20 (up to three lines). */
function getTitleSize(linesAtBig: number): Fit {
  return linesAtBig > TITLE_BIG_LINES
    ? { size: TITLE_SMALL, maxLines: TITLE_SMALL_LINES }
    : { size: TITLE_BIG, maxLines: TITLE_BIG_LINES };
}

/** How many body lines (15/1.5) fit in `freePx`: up to three, none when not even one fits. */
function getBodyLines(freePx: number): number {
  return Math.max(0, Math.min(BODY_MAX_LINES, Math.floor((freePx + ROUNDING) / BODY_LINE_H)));
}

/** The one mute line under the body: the source and the detail joined; empty parts are left out. */
function getMuteLine(...parts: Array<string | undefined>): string {
  return parts.filter((part) => !!part && part.trim() !== '').join(MUTE_JOIN);
}

/**
 * Which buttons stay in the row and which go under "...". `main` is the solid one (the first button that is not quiet,
 * else the first), `alt` the one outline button (the next non-quiet one, only when solid + outline + "..." fit the
 * inner width on one line), -1 for none. Every other button, quiet ones first in their own order, is in `menu`.
 */
function splitButtons(args: { buttons: Button[]; moreW: number; innerW: number; gap: number }): Split {
  const { buttons, moreW, innerW, gap } = args;
  if (!buttons.length) return { main: -1, alt: -1, menu: [] };
  const loud = buttons.map((button, index) => (button.isQuiet ? -1 : index)).filter((index) => index >= 0);
  const main = loud.length ? loud[0] : 0;
  let alt = loud.length > 1 ? loud[1] : -1;
  if (alt >= 0 && buttons[main].width + gap + buttons[alt].width + gap + moreW > innerW) alt = -1;
  const menu = buttons.map((_button, index) => index).filter((index) => index !== main && index !== alt);
  return { main, alt, menu };
}

/** The side the "..." list opens: below the row when it is not cut by a shape and fits on screen (`roomBelow` is
 *  measured from the list's own top), else above it. With `isUpFirst` (desktop cards) it opens above, inside the card,
 *  whenever `roomAbove` holds it, and below only when there is truly no room above. */
function getMenuSide({
  isClipped,
  roomBelow,
  menuH,
  isUpFirst = false,
  roomAbove = 0
}: {
  isClipped: boolean;
  roomBelow: number;
  menuH: number;
  isUpFirst?: boolean;
  roomAbove?: number;
}): 'below' | 'above' {
  if (isUpFirst && roomAbove >= menuH) return 'above';
  return !isClipped && roomBelow >= menuH ? 'below' : 'above';
}

/** The transform origin of the "..." list as it grows out of its button: the button's centre (x) and the row edge it
 *  opens from (y), both measured in the card, taken into the list's own box (the list's left and top in the card). */
function getMenuOrigin(spot: { anchorX: number; anchorY: number; menuLeft: number; menuTop: number }): string {
  return `${spot.anchorX - spot.menuLeft}px ${spot.anchorY - spot.menuTop}px`;
}

if (typeof module !== 'undefined')
  module.exports = {
    PHONE_CARD_H,
    getMenuOrigin,
    MENU_GAP,
    getCardSizeVars,
    getCardHeightKind,
    isEmptyCard,
    getTitleSize,
    getBodyLines,
    getMuteLine,
    splitButtons,
    getMenuSide
  };
