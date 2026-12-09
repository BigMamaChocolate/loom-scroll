// caps: none
// Tapestry (pure): the cards below a card that closes slide up instead of jumping (FLIP: First, Last, Invert, Play).
// getFlipMoves(before, after) -> [{ key, dy }]: for every part measured on both sides of the redraw, how far it must
// start from its new place (before - after) so it looks like it never left its old one; a part that did not move (under
// one pixel), is gone or is new has none. getPartKey(item) -> the key a part keeps across a redraw (a card by its card,
// a zone by its zone, any other by its row and id). Tested in Node: tapestry/test/home/home-flip.test.js.

/** Moves of less than this many pixels are not worth a slide. */
const MIN_MOVE_PX = 1;

type Top = { key: string; top: number };
type Move = { key: string; dy: number };

/** How far each part that is in both lists must start from its new place. */
function getFlipMoves(before: Top[] | undefined, after: Top[] | undefined): Move[] {
  const was = new Map((before || []).map((entry) => [entry.key, entry.top]));
  const moves: Move[] = [];
  for (const entry of after || []) {
    const top = was.get(entry.key);
    if (top === undefined) continue;
    const shift = top - entry.top;
    if (Math.abs(shift) >= MIN_MOVE_PX) moves.push({ key: entry.key, dy: shift });
  }
  return moves;
}

/** The key a part keeps across a redraw. */
function getPartKey(item: { row?: string; part?: { id?: string; source?: any } }): string {
  const source = item.part && item.part.source;
  if (source && source.kind === 'card') return 'card:' + source.cardId;
  if (source && source.kind === 'zone') return 'zone:' + source.zone;
  return (item.row || '') + '/' + (item.part && item.part.id);
}

if (typeof module !== 'undefined') module.exports = { getFlipMoves, getPartKey, MIN_MOVE_PX };
