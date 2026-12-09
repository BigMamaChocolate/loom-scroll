// caps: none
// Tapestry (art): the heads of cards side by side line up like their feet (user, 2026-11-15: in the Learn row the
// explainer's tag sat 36 px below the word card's). Cards of one row that start on one top take the deepest top offset
// of the group for their tag, title and first body line, where each can reach it: words only move down, never into
// the buttons under them, a curve, the disc or a glyph. The lines meet by the button lines' own (look-button-line.ts).
//   getWordLineShifts(lines) -> how far each card's line moves down, in the same order
//   getWordFit(look) -> that room, and the room if the glyph stayed (they differ when the glyph rides down)
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/art/look-word-lines.test.js.
const { getSharedButtonLines, getLineDrop } = require('./look-button-line.ts');
const { getBoxGap, getGlyphMove, isRingInside, GLYPH_CLEAR, GLYPH_STEP } = require('../home/home-glyph-clear.ts');

/** The least room (px) words keep above the buttons under them. */
const WORDS_TO_BUTTONS = 12;
/** The step (px) a drop is tried by; the reach itself is always tried last. */
const DROP_STEP = 2;

/** One card's line: its part's top, where the line is now, and how far it may move down (all in the row's px). */
type WordLine = { top: number; y: number; room: number };
type Box = { x: number; y: number; w: number; h: number };

/** How far each line moves down so the lines of cards on one top meet; a card that cannot reach keeps its own. */
function getWordLineShifts(lines: readonly WordLine[]): number[] {
  const shared = getSharedButtonLines(
    lines.map((item) => ({ top: item.top, line: item.y, lowest: item.y + item.room }))
  );
  return shared.map((line, index) => line - lines[index].y);
}

type Look = {
  /** The boxes of the words that move with the line: this line and everything under it (the part's px). */
  boxes: readonly Box[];
  isInside: (x: number, y: number) => boolean;
  /** The curve margin words keep (rule 16). */
  curve: number;
  /** Where the buttons under the words begin (Infinity: none). */
  buttonsTop: number;
  /** The glyph's drawn box, or null when the card has none showing. */
  glyph: Box | null;
  /** How far the line needs to go to meet the deepest of its row. */
  reach: number;
  /** Px between the card's last box above its button line and that line (Infinity or left out: no button line). */
  slack?: number;
  /** Px the gap under the line may give back, so the words under it move that much less (default 0). */
  give?: number;
  /** Left out: the glyph stays where it is. Given (the Inspiration row): the glyph may ride down with the words. */
  rides?: Rides;
};

/** What a glyph that rides down with the words needs: its box (with the ride so far), the boxes that stay (the buttons
 *  and the words above the line) and the card's size. */
type Rides = { glyph: Box; fixed: readonly Box[]; card: { w: number; h: number } };

/** The deepest drop (px, at most `reach`) that keeps every word clear of a glyph, going down step by step. */
function getGlyphDrop(boxes: readonly Box[], glyph: Box | null, reach: number): number {
  if (!glyph) return reach;
  let best = 0;
  for (let step = 1; step <= Math.ceil(reach / DROP_STEP); step++) {
    const drop = Math.min(step * DROP_STEP, reach);
    if (!boxes.every((box) => getBoxGap(glyph, { ...box, y: box.y + drop }) >= GLYPH_CLEAR)) break;
    best = drop;
  }
  return best;
}

/**
 * How far (px, at most `reach`) a card's words may move down: they keep WORDS_TO_BUTTONS above the buttons, `curve`
 * from every curve and the disc of the card's real shape (the button lines' own test), and GLYPH_CLEAR from a glyph.
 * The result is that `room`, and `still`: the room if the glyph stayed where it is. They differ only when a glyph that
 * may ride (`rides`) holds the words back and still finds a spot once the words (and it) have dropped: the same test
 * as the clear pass makes (getGlyphMove), so the glyph is never left without one.
 */
function getWordFit(look: Look): { room: number; still: number } {
  const { boxes, isInside, curve, glyph } = look;
  if (!boxes.length || look.reach <= 0) return { room: 0, still: 0 };
  // (with a give the line may go that far past the free room; the curve and glyph tests still move every box by the
  // whole drop, which is stricter than the words under the line need: they move less)
  const reach = Math.min(look.reach, getFreeRoom(look) + (look.give || 0));
  if (reach <= 0) return { room: 0, still: 0 };
  const drop = getLineDrop([...boxes], isInside, { reach, under: 0, curve }),
    still = getGlyphDrop(boxes, glyph, drop);
  if (!glyph || !look.rides || still >= drop) return { room: still, still };
  return { room: Math.max(still, getRiddenDrop(look, drop)), still };
}

/**
 * The deepest drop (px, at most `drop`) the glyph can ride with the words (0: none): after it the clear pass puts the
 * glyph in the same place against the words as it has now (within the clear pass's own grid, GLYPH_STEP), and in the
 * card's shape. The buttons and the words above the line stay, so a glyph that would meet them does not ride.
 */
function getRiddenDrop(look: Look, drop: number): number {
  const now = getRiddenMove(look, 0);
  if (!now) return 0;
  for (let step = Math.ceil(drop / DROP_STEP); step >= 1; step--) {
    const lift = Math.min(step * DROP_STEP, drop),
      move = getRiddenMove(look, lift);
    if (move && Math.abs(move.dx - now.dx) <= GLYPH_STEP && Math.abs(move.dy - now.dy) <= GLYPH_STEP) return lift;
  }
  return 0;
}

/** Where the clear pass moves the glyph when the words (and the glyph) have dropped `lift` px: null when it has no spot
 *  in the card's shape. */
function getRiddenMove(look: Look, lift: number): { dx: number; dy: number } | null {
  const { glyph, fixed, card } = look.rides as Rides,
    words = [...fixed, ...look.boxes.map((box) => ({ ...box, y: box.y + lift }))],
    shifted = { ...glyph, y: glyph.y + lift },
    move = getGlyphMove({ glyph: shifted, card, words, isInside: look.isInside });
  if (!move) return null;
  return isRingInside({ ...shifted, x: shifted.x + move.dx, y: shifted.y + move.dy }, look.isInside) ? move : null;
}

/** How far the words may drop before they are WORDS_TO_BUTTONS from the buttons (Infinity: no buttons under them). */
function getFreeRoom(look: Pick<Look, 'boxes' | 'buttonsTop' | 'slack'>): number {
  const bottom = Math.max(...look.boxes.map((box) => box.y + box.h)),
    // (the card's boxes, not only its words: the button line is pushed down once the boxes above it run out of slack)
    slack = look.slack === undefined ? Infinity : look.slack;
  return Math.max(0, Math.min(look.buttonsTop - WORDS_TO_BUTTONS - bottom, slack));
}

/** How much of a line's drop must come out of the gap under it: the part of `shift` past the free room (0 if none). */
function getWordSqueeze(look: Pick<Look, 'boxes' | 'buttonsTop' | 'slack'>, shift: number): number {
  if (!look.boxes.length) return 0;
  return Math.max(0, shift - getFreeRoom(look));
}

if (typeof module !== 'undefined') {
  module.exports = { getWordLineShifts, getWordFit, getWordSqueeze, WORDS_TO_BUTTONS };
}
