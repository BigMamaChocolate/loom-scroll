// caps: none
// Tapestry (view): Home: the height of a phone media card (decision D9; mock design-pack/intake/media-card.html). The
// card is ONE box: the picture on top at the card's full width and its own ratio (never taller than 4:5, a taller
// picture is cut at the foot), then title (or nothing), a mute date line, the last two notes and the button line. So a
// tide part's height varies with its picture. The space is held from the first draw: the ratio the card stored, else
// 16:9; a picture of another shape is cropped to it when it arrives, so nothing moves.
//   getMediaHeldRatio(stored) -> the width / height the picture is drawn at, before and after it loads
//   getMediaBoxRatio(stored) -> the picture box's width / height on the phone (16:9, or squarer; css caps its height)
//   getMediaPicH(width, ratio) -> the picture's height in px
//   getMediaPartH(width, { ratio, hasTitle, noteCount }) -> the whole card's planned height in px
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-media-size.test.js.

const MEDIA_MAX_RATIO_H = 1.25; // (height / width: 4:5)
const RATIO_WIDE = 16;
const RATIO_TALL = 9;
const MEDIA_DEFAULT_RATIO = RATIO_WIDE / RATIO_TALL; // (width / height when the card has not stored one)
const PAD_TOP = 20;
const TITLE_H = 32;
const DATE_H = 20;
const NOTE_H = 24;
const NOTES_MAX = 2;
const GAP = 12;
const BUTTON_H = 44;
const PAD_BOTTOM = 24;

type MediaSizeOptions = { ratio?: number; hasTitle?: boolean; noteCount?: number };

/** The ratio a media picture is held at: the stored one (cut to 4:5), else 16:9. */
function getMediaHeldRatio(stored?: number): number {
  return stored && stored > 0 ? Math.max(stored, 1 / MEDIA_MAX_RATIO_H) : MEDIA_DEFAULT_RATIO;
}

/** The width / height of the picture BOX on the phone: 16:9 for a landscape (or unknown) picture, its own shape for a
 * squarer one, cut to 4:5 when taller. The css caps the box's height so the card stays a standard card's height. */
function getMediaBoxRatio(stored?: number): number {
  return Math.min(getMediaHeldRatio(stored), MEDIA_DEFAULT_RATIO);
}

/** The picture's height at its own ratio (width / height), cut to 4:5; an unknown ratio is 16:9. */
function getMediaPicH(width: number, ratio?: number): number {
  const known = ratio && ratio > 0 ? ratio : MEDIA_DEFAULT_RATIO;
  return Math.min(Math.round(width / known), Math.round(width * MEDIA_MAX_RATIO_H));
}

/** The card's planned height: picture, then title, date line, up to two notes, and the button line. */
function getMediaPartH(width: number, options: MediaSizeOptions = {}): number {
  const { ratio, hasTitle = false, noteCount = 0 } = options;
  const words = PAD_TOP + (hasTitle ? TITLE_H : 0) + DATE_H + Math.min(Math.max(noteCount, 0), NOTES_MAX) * NOTE_H;
  return getMediaPicH(width, ratio) + words + GAP + BUTTON_H + PAD_BOTTOM;
}

if (typeof module !== 'undefined')
  module.exports = { MEDIA_MAX_RATIO_H, getMediaHeldRatio, getMediaBoxRatio, getMediaPicH, getMediaPartH };
