// caps: none
// Tapestry (pure): Home, desktop: the rule that a card's words and buttons sit together at its foot (user, 2026-11-23:
// "there shouldnt ever be a case of text on top, free space in between, buttons on bottom. Either you move the text
// down to the bottom of the card or move the buttons up to the text. Pref for bottom"), and which cards take the phone
// card's look: the name at the top, the line-art glyph centred in the empty space, the words and buttons together
// at the foot. Only the cards of the infinite scroll (the endless feed below the fixed rows) take that look; the
// rows above it keep exactly the glyphs they had on main (user, 2026-11-23: "I only wanted glyphs on the infinite
// scroll part"; "whatever ... already had a glyph keeps it"). A card above it with a glyph also keeps its words.
// getWordsDrop({ wordsBottom, footTop }) -> px to drop the words (0 when the gap is already a plain gap)
// getDropInside(drop, isInside) -> the largest drop, in steps, for which the dropped words stay inside the card's shape
// getRaiseInside(room, isInside) -> px to raise words out of a cut-out they sit behind (0: inside already / no room)
// getRowFootLine(cards) -> the one line the first words of cards side by side stand on after the foot drop
// getRowFootDrop(line, top, isInside) -> the drop that brings a card's first words to that line, as far as it can
// getLabelShifts(labels) -> how far each card's label goes down to meet the lowest label of the row, within its room
// getBlockRows(top, bottom) -> the heights the top line, middle and foot of a block of words are tested at
// getFootSamples(from, last) -> the x positions the foot of a block of words is tested at
// isRoomyCard({ isInScroll, slotHeight, hasPicture }) -> whether the card may take the phone card's look
// hasRoomyEmpty(emptyHeight) -> whether the empty space above the words is room enough for it
// The measuring itself is home-look-foot-words-view.ts. Tested in Node: test/home/home-look-foot-words.test.js.

/** The gap kept between the foot of the words and the button line, in px (the phone card's own gap). */
const WORDS_FOOT_GAP = 20;
/** A gap under this many px beyond the kept one is a plain gap between words and buttons: nothing moves. */
const PLAIN_SLACK = 24;
/** A slot is tall enough for the phone card's look from this height, in px. */
const ROOMY_MIN_HEIGHT = 480;
/** The plain empty space (between the name and the words) a card needs to take the phone card's look, in px. */
const ROOMY_EMPTY = 240;
/** The steps (px) a drop is shortened by while the dropped words would leave the card's shape. */
const DROP_STEP = 8;
/** The words' foot is tested this far (px) in from their sides, at this many points across (a bite rises mid-way). */
const CORNER_INSET = 4;
const FOOT_SAMPLES = 7;
const SAMPLE_SIDES = 2;

/** @returns how far (px) to drop the words so they sit WORDS_FOOT_GAP above the button line; 0 when the gap is not more
 *  than a plain gap (slack included) or the words have no room to move (a negative gap) */
function getWordsDrop({ wordsBottom, footTop }: { wordsBottom: number; footTop: number }): number {
  const gap = footTop - wordsBottom;
  return gap > WORDS_FOOT_GAP + PLAIN_SLACK ? Math.round(gap - WORDS_FOOT_GAP) : 0;
}

/** @returns the largest drop (px, in steps of DROP_STEP, never more than `drop`) for which `isInside` says the dropped
 *  words are still inside the card's real shape (a curved foot or a bite takes room); 0 when none is */
function getDropInside(drop: number, isInside: (dropped: number) => boolean): number {
  for (let tried = drop; tried > 0; tried -= DROP_STEP) if (isInside(tried)) return tried;
  return 0;
}

/** @returns how far (px, in steps of DROP_STEP, within `room`) to raise words that sit behind the card's cut-out (a
 *  neighbour's circle over it) until `isInside` says they are clear of it; 0 when they are inside already or no step
 *  within the room clears it */
function getRaiseInside(room: number, isInside: (raised: number) => boolean): number {
  if (isInside(0)) return 0;
  for (let tried = DROP_STEP; tried <= room; tried += DROP_STEP) if (isInside(tried)) return tried;
  return 0;
}

/** What the foot rule knows of one card of a row: where its first block of words stands (top) and its reach, the
 *  most it could drop with its words WORDS_FOOT_GAP above its foot and inside its shape (not the slack-gated drop it
 *  wants); both in one px, the part's. */
type RowFoot = { top: number; drop: number };

/** @returns the line the first blocks of the words of cards side by side stand on after the foot drop: the lowest
 *  line every card can reach (a card that cannot drop counts at its own top), but never above any card's top, which
 *  its shape and padding gave it ("words start on the same line across a row") */
function getRowFootLine(cards: readonly RowFoot[]): number {
  const lowestTop = Math.max(...cards.map((card) => card.top)),
    highestReach = Math.min(...cards.map((card) => card.top + Math.max(0, card.drop)));
  return Math.max(lowestTop, highestReach);
}

/** @returns how far (px) one card's first block drops to reach `line`: as far as `isInside` says its dropped words stay
 *  inside the card's shape (steps of DROP_STEP), and 0 for a card that is on the line or below it */
function getRowFootDrop(line: number, top: number, isInside: (dropped: number) => boolean): number {
  return line > top ? getDropInside(line - top, isInside) : 0;
}

/** One card's label: where it stands (the part's px) and the room its dropped words give it to go down (their drop:
 *  the label moves down by a translate and the title stays, so the gap between them closes by that much). */
type RowLabel = { top: number; give: number };

/** @returns how far (px) each label goes down to stand on the lowest label of its row, at most its `give` */
function getLabelShifts(labels: readonly RowLabel[]): number[] {
  const lowest = Math.max(...labels.map((label) => label.top));
  return labels.map((label) => Math.max(0, Math.min(lowest - label.top, label.give)));
}

/** @returns the positions (FOOT_SAMPLES of them, from `from` to `last`, inset at both ends) the foot of a block of
 *  words is tested at */
function getFootSamples(from: number, last: number): number[] {
  const inner = last - from - SAMPLE_SIDES * CORNER_INSET;
  return Array.from(
    { length: FOOT_SAMPLES },
    (_unused, index) => from + CORNER_INSET + (inner * index) / (FOOT_SAMPLES - 1)
  );
}

/** @returns the heights (top line, middle, foot) a block of words is tested at: its top lines hide behind a curved
 *  cut-out as well as its foot (the Decision text behind the crescent, 128 px) */
function getBlockRows(top: number, bottom: number): number[] {
  return [top + CORNER_INSET, (top + bottom) / SAMPLE_SIDES, bottom];
}

/** @returns true for a card that may take the phone card's look: a card of the infinite scroll in a tall slot, with no
 *  picture */
function isRoomyCard(card: { isInScroll: boolean; slotHeight: number; hasPicture: boolean }): boolean {
  if (card.hasPicture || card.slotHeight < ROOMY_MIN_HEIGHT) return false;
  return card.isInScroll;
}

/** @returns whether the empty space left above the words (once dropped) is room enough for the phone card's look */
function hasRoomyEmpty(emptyHeight: number): boolean {
  return emptyHeight >= ROOMY_EMPTY;
}

if (typeof module !== 'undefined')
  module.exports = {
    getWordsDrop,
    getDropInside,
    getFootSamples,
    getBlockRows,
    getRaiseInside,
    getRowFootLine,
    getRowFootDrop,
    getLabelShifts,
    isRoomyCard,
    hasRoomyEmpty,
    WORDS_FOOT_GAP,
    ROOMY_MIN_HEIGHT,
    ROOMY_EMPTY
  };
