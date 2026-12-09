// caps: none
// Tapestry (view): Home, the phone Runner Motif held to the one main height (B2, user, 2026-11-18: "All non text box
// shaped cards on mobile need to be the same exact height."). The Motif is laid out at the main height
// (art/look-motif-board.ts), so every card part of it is the main height, within 1 px: the measured main height when
// the caller knows it, else the card parts must agree with each other inside the main height's range (360-640,
// home-phone-main-card-rules.ts). Two exceptions: the Motif's text box part (as tall as its words, up to the tall cap,
// as it was) and a part that is not a card (isCard false), which keeps its own height. A Motif that fails a check at
// that height (a header 28 px clear of the curves, a text box past its cap, no room for the cards) is not drawn, and
// the tide is plain template cards , which are the main height. A media card at the main height has the room
// the plain media card has (its picture takes what the words leave); a photo card in a part of any other height needs
// the old minimum. Pure: no Obsidian, no DOM.
//   canShapeHold(parts, mainH?) -> whether every part {h, hasPhoto, isTile?, isCard?, isMedia?, isTextBox?, headerW?}
//   is at the main height (a tile is a card unless isCard is false), a media card has room and the header fits
// Tested in Node: tapestry/test/home/home-phone-motif-rules.test.js.
const { PHONE_CARD_H } = require('./home-phone-card-rules.ts');
const { isHeaderHeld } = require('./home-phone-post-rules.ts');
const { MAIN_FLOOR_H, MAIN_CAP_H } = require('./home-phone-main-card-rules.ts');

/** A photo post's least height (a media card or a card on its picture): the header row, the picture's 96 px box, the
 *  title, the mute line and the button row. Less and the button row is cut off by the next part. */
const MEDIA_MIN_H = 410;

/** How far a card part may be from the main height, in px (the rounding of a laid-out board). */
const HEIGHT_SLACK = 1;

type PartHold = {
  h: number;
  hasPhoto?: boolean;
  isTile?: boolean;
  isCard?: boolean;
  isMedia?: boolean;
  isTextBox?: boolean;
  headerW?: number;
};

/** Whether a part is one the one-height rule counts: not the text box, and not a tile that is no card. */
const isCounted = (part: PartHold): boolean => !part.isTextBox && !(part.isTile && part.isCard === false);

/** Whether one part is not too short for its picture (a part at the main height has the room the plain media card has)
 *  and its header row sits 28 px clear of its curves (phone: headers keep clear of curves; a tile, an art card, has no
 * header), and the text box is no taller than the tall cap. */
function isPartRoomy(part: PartHold, mainH?: number): boolean {
  const isPhotoPost = part.isMedia || (part.hasPhoto && !part.isTile),
    isAtMain = mainH !== undefined && Math.abs(part.h - mainH) <= HEIGHT_SLACK,
    isHeaderRoom = part.isTile || isHeaderHeld(part.headerW);
  return (
    (!isPhotoPost || isAtMain || part.h >= MEDIA_MIN_H) &&
    isHeaderRoom &&
    (!part.isTextBox || part.h <= PHONE_CARD_H.tall)
  );
}

/** Whether the shape holds its cards at the one main height. */
function canShapeHold(parts: PartHold[], mainH?: number): boolean {
  if (!parts.every((part) => isPartRoomy(part, mainH))) return false;
  const counted = parts.filter(isCounted);
  if (!counted.length) return true;
  const target = mainH ?? counted[0].h;
  if (mainH === undefined && (target < MAIN_FLOOR_H || target > MAIN_CAP_H)) return false;
  return counted.every((part) => Math.abs(part.h - target) <= HEIGHT_SLACK);
}

if (typeof module !== 'undefined') module.exports = { MEDIA_MIN_H, canShapeHold };
