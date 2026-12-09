// caps: none
// Tapestry (view): Home: a liked video inside a shaped card on desktop (design laws 16, 63, 67). The video's media
// box is a rectangle with 16 px corners, inset in the card part's safe area (art/look-gap-check.ts: at least
// 32 px from every curve, bite and edge, so more than the 20 px of rule 16), as wide as the safe area (user,
// 2026-11-15: "picture fills the card"); the safe area is first made even (getEvenSafe: equal insets left and right,
// the picture, title and buttons in one content box, user 2026-11-15); the 16:9 thumbnail fills the box cropped
// (object-fit cover; a tall box never cuts more than a tenth of its area, a wide, low one cuts more from the top and
// foot). The card's title, notes and buttons sit under it
// (home-media-card.ts draws them). A part holds a video when its box would be at least VIDEO_MIN_W wide with the room
// the words need left under it.
//   getVideoWordsH(noteCount) -> the height the words under the box need (title, date, notes, buttons)
//   getVideoBox(safe, wordsH) -> { x, y, w, h } from the part's top left, null when the part cannot hold one
//   pickVideoPart(safes, wordsH) -> the index of the safe area holding the largest box (first of a tie), -1 for none
//   placeVideoCards(cards, slots) -> Map<slot, { card, video? }>: videos go to the slots that hold the largest boxes,
//     the other cards fill the slots left, in order; null when a video has no slot that holds it
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tides-video.test.js.
const { getTideThumb } = require('./home-tides-thumb.ts');

type Rect = { x: number; y: number; w: number; h: number };
type VideoBox = Rect & { words: number };
type VideoCard = { id: string; notes?: unknown[]; pic?: { path?: string; href?: string } };
type Slot = { safe?: Rect; top?: number }; // (top: the part's own top in its row; parts on one top sit side by side)
type Hold<Card> = { card: Card; video?: VideoBox };

const VIDEO_RATIO_W = 16;
const VIDEO_RATIO_H = 9;
/** The corner of the box in px; the least box width (a multiple of 16, so a 16:9 box is whole pixels). */
const VIDEO_CORNER = 16;
const VIDEO_MIN_W = 288;
// The room for the words under the box: a gap, a title cut at two lines, the date line, up to two notes, a gap and the
// 44 px button line (the numbers of home-media-size.ts).
const WORDS_GAP = 16;
const TITLE_H = 64;
const DATE_H = 20;
const NOTE_H = 24;
const NOTES_SHOWN = 2;
const BUTTONS_GAP = 12;
const BUTTON_H = 44;
const SIDE_BY_SIDE_MIN = 2; // (videos it takes to line up)
const WORDS_COLUMN_W = 200; // (the words column beside a wide part's video)
const WORDS_COLUMN_GAP = 24;
/** The share of a 16:9 thumbnail's area that stays in the box; the box ratio stays between these (1.6 and 1.975). */
const KEPT_AREA = 0.9;
const RATIO_MIN = (VIDEO_RATIO_W / VIDEO_RATIO_H) * KEPT_AREA;
const RATIO_MAX = VIDEO_RATIO_W / VIDEO_RATIO_H / KEPT_AREA;

/** The box inside maxW x maxH: the whole width (the picture, title and buttons share one content box with equal side
 *  insets, user 2026-11-15), the height the words leave, cut to keep a tall box within a tenth of the thumbnail's area;
 *  a wide, low box is cropped more (the top and foot of the picture). null when under VIDEO_MIN_W wide. */
function getFilledBox(maxW: number, maxH: number): { w: number; h: number } | null {
  const height = Math.floor(maxH);
  // (a part holds a box where one of the least width fits with the crop held to a tenth: the same parts as ever)
  if (maxW < VIDEO_MIN_W || height < Math.ceil(VIDEO_MIN_W / RATIO_MAX)) return null;
  return { w: maxW, h: Math.min(height, Math.floor(maxW / RATIO_MIN)) };
}

/** The width a box would have had with the crop held to a tenth: what a part must beat to go side by side. */
function getCappedWidth(box: { w: number; h: number }): number {
  return Math.min(box.w, Math.floor(box.h * RATIO_MAX));
}

/** The safe area with equal insets left and right: the larger of the two on both sides, so the picture, the title and
 *  the buttons share one content box centred in the part (a curve on one side no longer pushes it off centre). */
function getEvenSafe<Area extends Rect | undefined>(safe: Area, partWidth: number): Area {
  if (!safe) return safe;
  const inset = Math.max(safe.x, partWidth - safe.x - safe.w);
  return { ...safe, x: inset, w: partWidth - inset - inset } as Area;
}

/** How wide a part really shows. A part may run under the part beside it (its rectangle is wider than its shape: the
 *  neighbour's card, and a gutter, are cut out of it), so its right inset is measured to where the neighbour begins,
 *  not to the rectangle's end (the user, 2026-11-23: a left card kept 135 px empty on the left because the hidden
 *  overlap counted as room on the right). `others` are the other card parts' rectangles (circles are curves, not
 *  neighbours); only those that start inside the part and share the safe area's height count. */
function getShownWidth(rect: Rect, safe: Rect, around: { others: Rect[]; gutter: number }): number {
  const top = rect.y + safe.y,
    foot = top + safe.h;
  return around.others
    .filter((other) => other.x > rect.x && other.x < rect.x + rect.w && other.y < foot && other.y + other.h > top)
    .reduce((width, other) => Math.min(width, other.x - around.gutter - rect.x), rect.w);
}

/** Whether a wide part's words column is worth its room: only with notes to put in it (the user, 2026-11-23, "Picture
 *  grows to fill": with none the picture takes the whole width and the buttons stay at the foot). */
function getIsWordsBeside(noteCount: number): boolean {
  return noteCount > 0;
}

/** The height of a 16:9 box (the side-by-side one) of this width. */
function getSideBySideHeight(width: number): number {
  return (width * VIDEO_RATIO_H) / VIDEO_RATIO_W;
}

/** The height the words under the box need: more notes (the last two show) need more room. */
function getVideoWordsH(noteCount: number): number {
  const notes = Math.min(Math.max(noteCount, 0), NOTES_SHOWN);
  return WORDS_GAP + TITLE_H + DATE_H + notes * NOTE_H + BUTTONS_GAP + BUTTON_H;
}

/** The box at the safe area's top left: the safe width, and all the height the words leave (cut to the ratios the
 *  thumbnail's crop allows); null when that is under VIDEO_MIN_W wide. */
function getVideoBox(safe: Rect | undefined, wordsH: number): VideoBox | null {
  if (!safe || safe.w <= 0 || safe.h <= 0) return null;
  const box = getFilledBox(safe.w, safe.h - wordsH);
  return box && { x: safe.x, y: safe.y, ...box, words: wordsH };
}

/** Side by side (a wide part): the video box left with the title and date under it, a column right holding the notes
 *  and the buttons (css: home-tides.css `tp-l2-video-side`). The width is the safe width less the column and its gap,
 *  capped so the 16:9 height plus the title and date under it fit the height left under `top`, in whole 16 px steps;
 *  0 (stay stacked) unless that is wider than the stacked box. */
function getSideBySideWidth(safe: Rect, top: number, stackedW: number): number {
  const heightLeft = safe.y + safe.h - top - WORDS_GAP - TITLE_H - DATE_H,
    byHeight = (heightLeft * VIDEO_RATIO_W) / VIDEO_RATIO_H,
    width = Math.floor(Math.min(safe.w - WORDS_COLUMN_W - WORDS_COLUMN_GAP, byHeight) / VIDEO_CORNER) * VIDEO_CORNER;
  return width > stackedW ? width : 0;
}

/** The safe area that holds the largest box (the first of a tie); -1 when none holds one. */
function pickVideoPart(safes: (Rect | undefined)[], wordsH: number): number {
  let best = -1,
    bestW = 0;
  safes.forEach((safe, index) => {
    const box = getVideoBox(safe, wordsH);
    if (box && box.w > bestW) {
      best = index;
      bestW = box.w;
    }
  });
  return best;
}

/** The cards on the slots: each video takes the free slot that holds the largest box (the first video first), then the
 *  other cards fill the slots left in order. null when a video finds no slot that holds one. */
function placeVideoCards<Card extends VideoCard, Item extends Slot>(
  cards: Card[],
  slots: Item[]
): Map<Item, Hold<Card>> | null {
  const free = slots.slice(),
    placed = new Map<Item, Hold<Card>>();
  for (const card of cards.filter((each) => getTideThumb(each))) {
    const words = getVideoWordsH((card.notes || []).length),
      seat = pickVideoPart(
        free.map((slot) => slot.safe),
        words
      );
    if (seat < 0) return null;
    const [slot] = free.splice(seat, 1);
    placed.set(slot, { card, video: getVideoBox(slot.safe, words) as VideoBox });
  }
  for (const card of cards.filter((each) => !getTideThumb(each))) {
    const slot = free.shift();
    if (slot) placed.set(slot, { card });
  }
  alignVideoBoxes(placed);
  return placed;
}

/** The height a safe area leaves for the box when it starts `top` px down, words under it. */
function getRoomUnder(safe: Rect, top: number, words: number): number {
  return safe.y + safe.h - top - words;
}

/** Videos in parts that start on one top sit side by side: their boxes take one top (the deepest safe top among them)
 *  and one height (the least room under the top, and the least the crop limit allows), so the pictures and the titles
 *  under them line up (rule 13's shared line, user 2026-11-12). Each keeps its own safe width: every picture fills its
 *  own content box. Left as they are when a box would be under VIDEO_MIN_W wide. */
function alignVideoBoxes<Card, Item extends Slot>(placed: Map<Item, Hold<Card>>): void {
  const rows = new Map<number, [Item, Hold<Card>][]>();
  for (const [slot, hold] of placed) {
    if (!hold.video || typeof slot.top !== 'number') continue;
    rows.set(slot.top, (rows.get(slot.top) || []).concat([[slot, hold]]));
  }
  for (const row of rows.values()) {
    if (row.length < SIDE_BY_SIDE_MIN) continue;
    const top = Math.max(...row.map(([slot]) => (slot.safe as Rect).y)),
      room = Math.min(
        ...row.map(([slot, hold]) => getRoomUnder(slot.safe as Rect, top, (hold.video as VideoBox).words))
      ),
      boxes = row.map(([slot]) => getFilledBox((slot.safe as Rect).w, room));
    if (boxes.some((box) => !box)) continue;
    const height = Math.min(...boxes.map((box) => (box as { h: number }).h));
    for (const [index, [slot, hold]] of row.entries()) {
      const video = hold.video as VideoBox;
      hold.video = { ...video, x: (slot.safe as Rect).x, y: top, w: (boxes[index] as { w: number }).w, h: height };
    }
  }
}

if (typeof module !== 'undefined')
  module.exports = {
    VIDEO_CORNER,
    VIDEO_MIN_W,
    WORDS_COLUMN_GAP,
    WORDS_COLUMN_W,
    getCappedWidth,
    getEvenSafe,
    getIsWordsBeside,
    getShownWidth,
    getSideBySideHeight,
    getSideBySideWidth,
    RATIO_MAX,
    RATIO_MIN,
    getVideoBox,
    getVideoWordsH,
    pickVideoPart,
    placeVideoCards
  };
