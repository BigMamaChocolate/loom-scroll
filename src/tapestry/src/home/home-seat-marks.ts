// caps: none
// Tapestry (view): Home, the marks a seat wears for the css, in place of parent selectors that look down the tree
// (:has). The code that draws or changes a seat's content writes the answer on the seat the css already styles:
//   wh-l2-life       the seat holds the sign-of-life line (markLifeSeat)
//   wh-l2-has-pic    the seat holds a picture (an img of its own) (markSlotPicture)
//   wh-ph-shows-pic  the phone card holds a media tap, a player or an inset picture (markPhonePicture)
// Each is read from the DOM as it is, so calling it again changes nothing; one that has nothing to take the class
// (a fake element in a test) is left alone.

const LIFE = 'wh-l2-life';
const HAS_PIC = 'wh-l2-has-pic';
const SHOWS_PIC = 'wh-ph-shows-pic';

/** Whether the element can be searched and can take a class. */
const isMarkable = (element: any): boolean =>
  !!element && typeof element.querySelector === 'function' && !!element.classList && !!element.classList.toggle;

/** Marks the seat while the card drawn in it is the sign-of-life line. Called when the card is drawn in its seat. */
function markLifeSeat(seat: any, card: any) {
  if (!seat || !seat.classList || !card || !card.classList) return;
  seat.classList.toggle(LIFE, card.classList.contains('wh-life-line'));
}

/** Marks the seat while it holds a picture of its own. Called wherever a seat's picture is drawn, set or dropped. */
function markSlotPicture(seat: any) {
  if (!isMarkable(seat)) return;
  seat.classList.toggle(HAS_PIC, !!seat.querySelector('.wh-pic-img'));
}

/** Marks the phone card while a media tap, a player or an inset picture is in it. */
function markPhonePicture(part: any) {
  if (!isMarkable(part)) return;
  part.classList.toggle(SHOWS_PIC, !!part.querySelector('.wh-ph-media-tap, .wh-ph-media-hold, .wh-ph-inset'));
}

if (typeof module !== 'undefined') module.exports = { markLifeSeat, markSlotPicture, markPhonePicture };
