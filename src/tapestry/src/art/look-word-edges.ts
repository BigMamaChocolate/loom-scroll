// caps: none
// Tapestry (art): the words of cards stacked in one column of a Motif start on one vertical line (words start
// on one line; they keep 20 px off every curve). A card whose words were set in to clear a curve (its
// neighbour's big corner sweeps past it) is first asked to give the inset back (getWordEdgePulls: the view keeps it
// only where the words still clear the curve); where it cannot, the cards in its column move IN to its edge
// (getWordEdgeShifts), so no card gets closer to a curve. Cards are in one column when their parts share a left side:
// in the swoosh a lower part may start above the upper one's foot (its shape sweeps up beside it), so for those the
// parts' tops and heights are not compared. Parts whose left sides differ a little (their shapes sweep in and out) are
// one column too when they carry their box and stand one above the other (user, 2026-12-11: the cream Music card's
// words stood 66 px left of the picture card's above it). A difference wider than MAX_ALIGN (a pull) or MAX_SHIFT (a
// move in) is a different layout (a centred quote, say), not a curve's inset, and is left alone. The card above is
// pulled out only by what a curve explains (MAX_ALIGN): a picture card's words are inset for its picture and bite.
//   getWordEdgeShifts(cards) -> how far each card's words move right, in the same order
//   getWordEdgePulls(cards) -> how far each card's words would move left, in the same order
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/art/look-word-edges.test.js.

/** Parts whose left sides are within this many px share a column. */
const SAME_SIDE = 2;
/** Parts that stand one above the other count as one column when their left sides are within this many px. */
const STACK_SPREAD = 60;
/** ...and when they are no further apart than this (px) down the page. */
const STACK_GAP = 60;
/** The widest difference (px) between two edges that is a curve's inset and so is pulled back out. */
const MAX_ALIGN = 40;
/** The widest difference (px) a card's words move in to meet the words of the card above (a bite and a picture can
 *  inset them far); only for a card that carries its box, so is known to stand in that column. */
const MAX_SHIFT = 100;
/** The widest difference (px) between the blocks of ONE card that is lined up (a curve can push one block in far). */
const MAX_BLOCK_ALIGN = 100;
/** Cards it takes to share a line. */
const MIN_CARDS = 2;
const HALF = 2;

/** One card: its part's left side and where its words start (both in the row's px); with the part's top, width and
 *  height, parts whose left sides differ a little can be told to stand one above the other. */
type EdgeCard = { left: number; edge: number; top?: number; width?: number; height?: number };

/** True when the two parts are in one column: the same left side, or (with their boxes) near it, overlapping across by
 *  at least half the narrower one and one above the other within STACK_GAP. */
function isStacked(first: EdgeCard, second: EdgeCard): boolean {
  if (Math.abs(first.left - second.left) <= SAME_SIDE) return true;
  const { top, width, height } = first,
    { top: otherTop, width: otherWidth, height: otherHeight } = second;
  if (top === undefined || width === undefined || height === undefined) return false;
  if (otherTop === undefined || otherWidth === undefined || otherHeight === undefined) return false;
  if (Math.abs(first.left - second.left) > STACK_SPREAD) return false;
  const overlap = Math.min(first.left + width, second.left + otherWidth) - Math.max(first.left, second.left),
    down = top <= otherTop ? otherTop - (top + height) : top - (otherTop + otherHeight);
  return overlap >= Math.min(width, otherWidth) / HALF && down >= -1 && down <= STACK_GAP;
}

/** The edges of the cards in `index`'s column whose edge is within MAX_ALIGN of its own, one hop after another (its
 *  own included): the cards that would start on one line. A card whose edge is far from every other is on its own. */
function getColumn(cards: readonly EdgeCard[], index: number, reach: number): number[] {
  const edges = cards
      .filter((other) => other === cards[index] || isStacked(other, cards[index]))
      .map((other) => other.edge)
      .sort((first, second) => first - second),
    own = edges.indexOf(cards[index].edge);
  let first = own,
    last = own;
  while (first > 0 && edges[first] - edges[first - 1] <= reach) first--;
  while (last < edges.length - 1 && edges[last + 1] - edges[last] <= reach) last++;
  return edges.slice(first, last + 1);
}

/** The edges each card's column would meet on, the furthest left and the furthest right; null when it has none. */
function getColumnEdges(
  cards: readonly EdgeCard[],
  index: number,
  reach: number
): { left: number; right: number } | null {
  const column = getColumn(cards, index, reach),
    left = Math.min(...column),
    right = Math.max(...column);
  return column.length < MIN_CARDS || right - left > reach ? null : { left, right };
}

/** How far each card's words move right so the words of a stacked column start on one line (0: keeps its own). */
function getWordEdgeShifts(cards: readonly EdgeCard[]): number[] {
  return cards.map((card, index) => {
    const edges = getColumnEdges(cards, index, card.width === undefined ? MAX_ALIGN : MAX_SHIFT);
    return edges === null ? 0 : Math.max(0, edges.right - card.edge);
  });
}

/** How far each card's words would move left to meet the column's nearest edge (0: keeps its own). The view tries
 *  this first, since it gives back the inset a curve asked for; it holds only where the words still clear the curve. */
function getWordEdgePulls(cards: readonly EdgeCard[]): number[] {
  return cards.map((card, index) => {
    const edges = getColumnEdges(cards, index, MAX_ALIGN);
    return edges === null ? 0 : Math.max(0, card.edge - edges.left);
  });
}

/** How far each block of one card's words (label, title, text) moves right so all the card's blocks start on one line:
 *  to the furthest-right block (a curve pushed that one in). 0 for the block that is there, and for every block when
 *  the blocks are further apart than MAX_BLOCK_ALIGN (a different layout, not a curve's inset). */
function getBlockShifts(edges: readonly number[]): number[] {
  if (edges.length < MIN_CARDS) return edges.map(() => 0);
  const furthest = Math.max(...edges);
  if (furthest - Math.min(...edges) > MAX_BLOCK_ALIGN) return edges.map(() => 0);
  return edges.map((edge) => furthest - edge);
}

/** A corner bigger than this (px) is a big curve (the normal corner is 28). */
const BIG_CORNER = 40;

/** Which side a card's row of buttons sits on: the right ('end', away from a big curve at the bottom left), else on
 *  the words' left edge ('start'). */
function getButtonSide(bottomLeftRadius: number): 'start' | 'end' {
  return bottomLeftRadius > BIG_CORNER ? 'end' : 'start';
}

if (typeof module !== 'undefined')
  module.exports = { getWordEdgePulls, getWordEdgeShifts, getBlockShifts, getButtonSide, MAX_ALIGN };
