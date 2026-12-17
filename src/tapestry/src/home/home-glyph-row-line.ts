// caps: none
// Tapestry (pure): Home, Look 2, desktop: the glyphs of one row of cards stand on one line. The clear pass places each
// glyph alone (home-glyph-clear.ts: the nearest spot clear of its own card's words), so their heights follow each
// card's words and nothing lines them up (owner, 2026-12-17: "Some glyphs are misaligned, especially respective to one
// another"). Here the row's automatic glyphs pick the line (a glyph's middle, in the row's px) that the most of them
// can sit on, and every glyph that can sits on it: inside its card, clear of its words and in its shape. A glyph that
// cannot stays where it is. A glyph that moves onto the line is first centred on what shows of its card; when that
// spot is not allowed it takes the allowed x nearest to the centre. A tile's glyph is not part of the line: the art
// centres it in what shows of its tile (art/look-shown-box.ts) and the row never pulls it off that place.
// Pure: boxes in, moves out. Tested in Node: tapestry/test/home/home-glyph-row-line.test.js.
const { getShownSpan, isClearOfWords, isRingInside, GLYPH_EDGE } = require('./home-glyph-clear.ts');

const HALF = 2;
/** Layout rounds to half pixels: a glyph a hair inside its clearance still counts as clear. */
const SLACK = 0.5;
/** A move under this many px is no move. */
const NO_MOVE = 0.01;

type Box = { x: number; y: number; w: number; h: number };
type Move = { dx: number; dy: number };
/** One glyph of the row: `top` is where its card starts down the row; the glyph, the card and the words are in the
 *  card's own px; `isBitten` is a card a neighbour bites into. */
type RowGlyph = {
  id: string;
  top: number;
  glyph: Box;
  card: { w: number; h: number };
  words: Box[];
  isInside?: (x: number, y: number) => boolean;
  isBitten: boolean;
  /** true for a tile: its glyph stays where the art centres it */
  isTile?: boolean;
};

/** True when the box is inside its card (20 px from the edges), clear of the words and its ring is in the shape. */
function isPlaceable(entry: RowGlyph, box: Box): boolean {
  const { card, words, isInside } = entry;
  const tight = { x: box.x + SLACK, y: box.y + SLACK, w: box.w - SLACK * HALF, h: box.h - SLACK * HALF };
  const isRoomy =
    tight.x >= GLYPH_EDGE &&
    tight.y >= GLYPH_EDGE &&
    tight.x + tight.w <= card.w - GLYPH_EDGE &&
    tight.y + tight.h <= card.h - GLYPH_EDGE;
  return isRoomy && isClearOfWords(tight, words) && (!isInside || isRingInside(tight, isInside));
}

/** @returns the x nearest to `centre` (the glyph's left edge; 1 px steps outward) where the box is placeable; null when
 *  no x on that line is */
function getNearestAllowedX(entry: RowGlyph, down: number, centre: number): number | null {
  const last = entry.card.w - entry.glyph.w;
  for (let step = 0; step <= last; step++) {
    for (const across of step ? [centre - step, centre + step] : [centre]) {
      if (across >= 0 && across <= last && isPlaceable(entry, { ...entry.glyph, x: across, y: down })) return across;
    }
  }
  return null;
}

/** @returns the move that puts the glyph's middle on `line` (the row's px): centred across on what shows of its card
 *  over its new rows (the card's middle when its shape is not known) first; when that spot is not allowed, across at
 *  the allowed x nearest to the centre; null when no x on that line is allowed */
function getMoveTo(entry: RowGlyph, line: number): Move | null {
  const { glyph, isInside } = entry,
    down = line - entry.top - glyph.h / HALF,
    whole = { left: 0, right: entry.card.w },
    span = (isInside ? getShownSpan(isInside, entry.card, { top: down, bottom: down + glyph.h }) : whole) || whole,
    across = getNearestAllowedX(entry, down, span.left + (span.right - span.left - glyph.w) / HALF);
  return across === null ? null : { dx: across - glyph.x, dy: down - glyph.y };
}

/** @param all the automatic, showing glyphs of one row (a tile's glyph is left out of the line)
 *  @returns the moves (on top of where each glyph is now) that put the most glyphs on one line, the line with the
 *  least total move on a tie; none for fewer than two glyphs */
function getRowLineMoves(all: RowGlyph[]): Array<{ id: string } & Move> {
  const row = all.filter((entry) => !entry.isTile);
  if (row.length < HALF) return [];
  let best: { count: number; cost: number; moves: Array<Move | null> } | null = null;
  for (const entry of row) {
    const line = entry.top + entry.glyph.y + entry.glyph.h / HALF,
      moves = row.map((other) => getMoveTo(other, line)),
      count = moves.filter(Boolean).length,
      cost = moves.reduce((sum, move) => sum + (move ? Math.hypot(move.dx, move.dy) : 0), 0);
    if (!best || count > best.count || (count === best.count && cost < best.cost)) best = { count, cost, moves };
  }
  if (!best) return [];
  const chosen = best.moves;
  return row.flatMap((entry, index) => {
    const move = chosen[index];
    return move && (Math.abs(move.dx) > NO_MOVE || Math.abs(move.dy) > NO_MOVE) ? [{ id: entry.id, ...move }] : [];
  });
}

if (typeof module !== 'undefined') module.exports = { getRowLineMoves };
