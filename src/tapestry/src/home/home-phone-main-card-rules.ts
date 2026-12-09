// caps: none
// Tapestry (view): Home, the phone feed's one main card (user, 2026-11-09: "on Facebook and Instagram there is one main
// thing, and then a hint of something more below to indicate for you to scroll"). A card is MAIN_SHARE of the feed's
// visible height (the scroller's height minus the fixed search bar), so at rest one card is the main thing and about a
// fifth of the next shows below it. B2 (user, 2026-11-18: "All non text box shaped cards on mobile need to be the same
// exact height."): that is the ONE height of every phone card, media, list, start, person and empty cards
// included; only a part of a Runner Motif (its board's geometry) and the text box card (as tall as its words) are left
// out. A floor and a cap keep short and very tall screens sane. The number reaches the css as variables set from the
// measured scroller (home-phone-card.ts), once on opening and on a resize or turn: no scroll listener, no snapping.
// Pure: no Obsidian, no DOM.
//   getVisibleH(scrollerH, barH) -> px of feed in view, 0 when not measured
//   getMainCardH(visibleH) -> the one height of a phone card
//   getMediaCardH(visibleH) -> the height of a media card: the same one height
//   getIsPictureDrawn(boxH) -> whether a media card's picture box (it takes the room the words leave) is 44 px or more
//   getKnownMainH() / setKnownMainH(h) -> the main height as the feed last measured it (a typical phone's until then),
//   which the Runner's phone Motifs are laid out at (art/look-motif-board.ts); set returns whether it changed
// Tested in Node: tapestry/test/home/home-phone-main-card-rules.test.js.

const MAIN_SHARE = 0.74;
const MAIN_FLOOR_H = 360;
const MAIN_CAP_H = 640;
/** A liked video's picture box under this height is not drawn: the card is its words on its tone. */
const PICTURE_FLOOR_H = 44;

/** The main height before the feed is measured: the 390 x 844 phone's. */
const TYPICAL_MAIN_H = 497;
let knownMainH = TYPICAL_MAIN_H;

const getClamped = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

function getVisibleH(scrollerH: number, barH: number): number {
  return scrollerH > barH ? Math.round(scrollerH - barH) : 0;
}

function getMainCardH(visibleH: number): number {
  return getClamped(Math.round(visibleH * MAIN_SHARE), MAIN_FLOOR_H, MAIN_CAP_H);
}

/** A media card is the same one height as every card (it was half as tall again). */
function getMediaCardH(visibleH: number): number {
  return getMainCardH(visibleH);
}

/** The main height as the feed last measured it. A phone Motif's rows are laid out at this one number, so a board, its
 *  parts and its section agree with the cards drawn beside it. */
const getKnownMainH = (): number => knownMainH;

/** Take a measured main height; true when it is not the one the Motifs were laid out at. */
function setKnownMainH(height: number): boolean {
  const isChanged = height !== knownMainH;
  knownMainH = height;
  return isChanged;
}

/** Whether a liked video's picture box (as laid out, 0 when not measured yet) is tall enough to be drawn. */
const getIsPictureDrawn = (boxH: number): boolean => !boxH || boxH >= PICTURE_FLOOR_H;

/** Whether a card takes the main height: every card does, the person card, a list card and an empty-state card
 *  included. The two left out: a part of a Runner Motif (it keeps its board's geometry) and the text box card (as tall
 *  as its words). */
const getIsMainCard = ({ isMotifPart, isTextBox = false }: { isMotifPart: boolean; isTextBox?: boolean }): boolean =>
  !isMotifPart && !isTextBox;

if (typeof module !== 'undefined')
  module.exports = {
    getIsMainCard,
    getKnownMainH,
    setKnownMainH,
    TYPICAL_MAIN_H,
    getIsPictureDrawn,
    PICTURE_FLOOR_H,
    getVisibleH,
    getMainCardH,
    getMediaCardH,
    MAIN_FLOOR_H,
    MAIN_CAP_H
  };
