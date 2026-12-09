// caps: none
// Tapestry (art): where the words of the Headlines cards (Next event, Best guess, Now) start (user, 2026-11-24: their
// words start at the top of the card, a little under the label, and the first line of each stands at the same height).
//   getHeadlineTopLine(baselines, limits) -> the line (px) the first lines all stand on, held up so no card goes behind
//     its cut-out (limits: the lowest line each card can take inside its shape); null when no card has words
//   getHeadlineTopShift(line, baseline) -> px to move a card's words down to that line; 0 inside the tolerance
//   getLinesThatFit({ room, lineHeight, floor }) -> how many lines of a title fit in `room` px, never under `floor`
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/art/look-headline-top.test.js.

/** A move under this many px is no move: layout rounds to half pixels. */
const TOLERANCE = 0.5;

/** The line the first lines stand on: the lowest any card's first line is now (words only ever move down), held up to
 *  the lowest line every card can take inside its own shape, so no card's words go behind a cut-out. */
function getHeadlineTopLine(baselines: readonly number[], limits: readonly number[] = []): number | null {
  if (!baselines.length) return null;
  return Math.min(Math.max(...baselines), ...limits);
}

/** How far (px) to move a card's words down so their first line stands on `line`; 0 when it is there already. */
function getHeadlineTopShift(line: number, baseline: number): number {
  const shift = line - baseline;
  return shift <= TOLERANCE ? 0 : shift;
}

type Room = { room: number; lineHeight: number; floor: number };

/** The most title lines `room` px holds (never fewer than `floor`, the lines the card keeps anyway). */
function getLinesThatFit({ room, lineHeight, floor }: Room): number {
  if (!(lineHeight > 0)) return floor;
  return Math.max(floor, Math.floor(room / lineHeight));
}

if (typeof module !== 'undefined') module.exports = { getHeadlineTopLine, getHeadlineTopShift, getLinesThatFit };
