// caps: none
// Tapestry (view): Work Home, Look 2: the automatic checks a built row must pass
// (the desktop layout rules, kept in the notes vault;
// checks P1-P3 and P7: the ones that read only the row's own geometry). The recipe engine runs them on every row it
// builds and falls back to plain boxes when one fails; the rules test (test/home/home-look-rules.test.js)
// runs them, and the checks that need the board's sizes (P4-P6, P8), on every case. A Runner Motif's parts are
// checked against each other by the Motif's own pixel checks (isOneMotif). Pure: no Obsidian, no DOM.
const { LOOK_GUTTER } = require('../art/look-tokens.ts');
import type { Part } from '../types/look-pack';

const SMALL_CORNER = 28; // (a corner at most this is a small corner; a bigger one is a curve)
const SLACK = 3; // (an interlock's rounding may leave its parts a pixel or two apart)
const HALVES = 2;
const END_BAR = 'end';
const OVERHANG = 'foot'; // (the Inspiration foot hangs below its band on purpose)

const getRight = (part: Part): number => part.rect.x + part.rect.w;
const getBottom = (part: Part): number => part.rect.y + part.rect.h;
const hasOverlapX = (first: Part, second: Part): boolean =>
  first.rect.x < getRight(second) && second.rect.x < getRight(first);
const hasOverlapY = (first: Part, second: Part): boolean =>
  first.rect.y < getBottom(second) && second.rect.y < getBottom(first);
/** Two parts of one Runner Motif: their gutters, overlaps and curves are the Motif's own, checked to the pixel by its
 *  gap check and shape rules when it is laid out (art/look-motif-board.ts) and again by C8 (home-look-rule-board.ts),
 *  so the rect checks here leave the pair alone. Parts of two Motifs, or a Motif and a box, are checked as ever. */
const isOneMotif = (first: Part, second: Part): boolean =>
  !!first.group && first.group.startsWith('motif:') && first.group === second.group;
const hasJoin = (first: Part, second: Part): boolean =>
  !!(first.bite || second.bite || first.clip || second.clip) || isOneMotif(first, second);
const isOverhang = (part: Part): boolean => part.id === OVERHANG;
const isNear = (first: Part, second: Part): boolean =>
  first.rect.x < getRight(second) + SLACK &&
  second.rect.x < getRight(first) + SLACK &&
  first.rect.y < getBottom(second) + SLACK &&
  second.rect.y < getBottom(first) + SLACK;

/** Whether a part is a circle (square, every corner half its side). */
const isRound = (part: Part): boolean => {
  const half = Math.min(part.rect.w, part.rect.h) / HALVES;
  return !!part.r && Math.abs(part.rect.w - part.rect.h) <= HALVES && part.r.every((corner) => corner >= half);
};
const isBigCurve = (part: Part): boolean =>
  (part.r ?? []).some((corner) => corner > SMALL_CORNER) || !!part.clip || !!part.bite;

/** Parts joined into sets: parts that `isConnected` to a member of a set belong to it. */
function getSets(parts: Part[], isConnected: (part: Part, other: Part) => boolean): Part[][] {
  const sets: Part[][] = [];
  for (const part of parts) {
    const touching = sets.filter((set) => set.some((other) => isConnected(part, other)));
    for (const set of touching) sets.splice(sets.indexOf(set), 1);
    sets.push([part].concat(...touching));
  }
  return sets;
}
const getBands = (parts: Part[]): Part[][] =>
  getSets(
    parts.filter((part) => !isOverhang(part)),
    hasOverlapY
  );
const getColumns = (band: Part[]): Part[][] => getSets(band, hasOverlapX);

/** P1 band edges: every column of parts spans its band, top to bottom. */
function getEdgeFaults(parts: Part[]): string[] {
  const faults: string[] = [];
  for (const band of getBands(parts)) {
    const top = Math.min(...band.map((part) => part.rect.y)),
      low = Math.max(...band.map(getBottom));
    for (const column of getColumns(band)) {
      const colTop = Math.min(...column.map((part) => part.rect.y)),
        colLow = Math.max(...column.map(getBottom));
      if (colTop !== top || colLow !== low)
        faults.push(`P1 ${column.map((part) => part.id)} spans ${colTop}-${colLow}, its band ${top}-${low}`);
    }
  }
  return faults;
}

/** P2, no undeclared overlap: faults for a part overlapping a later part that no bite or clip joins to it. */
const getOverlapFaults = (part: Part, solid: Part[]): string[] =>
  solid
    .filter(
      (other) =>
        other !== part &&
        hasOverlapX(part, other) &&
        hasOverlapY(part, other) &&
        !hasJoin(part, other) &&
        part.id < other.id
    )
    .map((other) => `P2 ${part.id} overlaps ${other.id}`);

/** P2, gutters: the nearest neighbour below and beside a part is 20 px away (or joined by a bite or clip). */
function getSpacingFaults(part: Part, solid: Part[]): string[] {
  const others = solid.filter((other) => other !== part),
    joined = others.filter((other) => isNear(part, other) && hasJoin(part, other)),
    unjoined = others.filter((other) => !joined.includes(other));
  const below = unjoined
      .filter((other) => hasOverlapX(part, other) && other.rect.y >= getBottom(part))
      .sort((first, second) => first.rect.y - second.rect.y)[0],
    beside = unjoined
      .filter((other) => hasOverlapY(part, other) && other.rect.x >= getRight(part))
      .sort((first, second) => first.rect.x - second.rect.x)[0];
  if (joined.some((other) => getBottom(other) > getBottom(part) || getRight(other) > getRight(part))) return [];
  const isGap = (gap: number, other: Part): boolean => gap === LOOK_GUTTER || other.id === END_BAR;
  const faults: string[] = [];
  if (below && !isGap(below.rect.y - getBottom(part), below))
    faults.push(`P2 ${part.id} to ${below.id} below: ${below.rect.y - getBottom(part)}`);
  if (beside && !isGap(beside.rect.x - getRight(part), beside))
    faults.push(`P2 ${part.id} to ${beside.id} beside: ${beside.rect.x - getRight(part)}`);
  return faults;
}

/** P2, sides: a circle joined to a partner (an interlock) is also 20 px from the nearest part outside the join on each
 *  side. The check above skips a part whose partner reaches past it (a circle under a wider card), so a circle that
 *  stood 30 px inside its column, 50 px from the cards either side, passed. */
function getSideFaults(part: Part, solid: Part[]): string[] {
  const others = solid.filter((other) => other !== part),
    joined = others.filter(
      (other) => hasJoin(part, other) && (isNear(part, other) || (hasOverlapX(part, other) && hasOverlapY(part, other)))
    );
  // (a partner as tall as the circle wraps it, a porthole's card: its bite sets the gutter, the curve check reads it)
  const isWrapped = joined.some((other) => other.rect.y <= part.rect.y && getBottom(other) >= getBottom(part));
  if (!joined.length || !isRound(part) || isWrapped) return [];
  const outside = others.filter((other) => !joined.includes(other) && hasOverlapY(part, other)),
    left = outside
      .filter((other) => getRight(other) <= part.rect.x)
      .sort((first, second) => getRight(second) - getRight(first))[0],
    right = outside
      .filter((other) => other.rect.x >= getRight(part))
      .sort((first, second) => first.rect.x - second.rect.x)[0],
    faults: string[] = [];
  // (a part farther off than the circle is wide is not its neighbour)
  const isOff = (gap: number): boolean => gap !== LOOK_GUTTER && gap < part.rect.w;
  if (left && isOff(part.rect.x - getRight(left)) && left.id !== END_BAR)
    faults.push(`P2 ${part.id} to ${left.id} on its left: ${part.rect.x - getRight(left)}`);
  if (right && isOff(right.rect.x - getRight(part)) && right.id !== END_BAR)
    faults.push(`P2 ${part.id} to ${right.id} on its right: ${right.rect.x - getRight(part)}`);
  return faults;
}

/** P2 gutters: the nearest neighbour below and beside is 20 px away (or joined by a bite or clip); no overlap. */
function getGutterFaults(parts: Part[]): string[] {
  const solid = parts.filter((part) => !isOverhang(part));
  return solid.flatMap((part) => [
    ...getOverlapFaults(part, solid),
    ...getSpacingFaults(part, solid),
    ...getSideFaults(part, solid)
  ]);
}

/** Whether a big corner of a part faces the row's outer edge or is small. */
function isCornerOuter(part: Part, total: number): boolean {
  const [topLeft, topRight, lowRight, lowLeft] = part.r ?? [0, 0, 0, 0],
    isLeft = part.rect.x === 0,
    isRight = getRight(part) === total;
  return (
    (topLeft <= SMALL_CORNER || isLeft) &&
    (lowLeft <= SMALL_CORNER || isLeft) &&
    (topRight <= SMALL_CORNER || isRight) &&
    (lowRight <= SMALL_CORNER || isRight)
  );
}

/** Whether a curve neighbours another curve across a gutter. */
const hasFacingCurve = (part: Part, parts: Part[]): boolean =>
  parts.some(
    (other) =>
      other !== part &&
      hasOverlapY(part, other) &&
      (other.rect.x - getRight(part) === LOOK_GUTTER || part.rect.x - getRight(other) === LOOK_GUTTER) &&
      isBigCurve(other)
  );

/** P3 lone curve: a circle has a partner (a column of two or more, a bite) or sits on the row's outer edge; another
 *  curve away from the outer edge has a partner or faces a neighbour with a curve. */
function getCurveFault(part: Part, row: { parts: Part[]; columns: Part[][]; total: number }): string | undefined {
  const { parts, columns, total } = row;
  if ((!isBigCurve(part) && !isRound(part)) || part.id === END_BAR) return undefined;
  const column = columns.find((set) => set.includes(part)) ?? [part];
  const isBitten = parts.some(
    (other) => other !== part && hasOverlapX(part, other) && hasOverlapY(part, other) && hasJoin(part, other)
  );
  if (column.length > 1 || isBitten) return undefined;
  if (isRound(part))
    return part.rect.x !== 0 && getRight(part) !== total
      ? `P3 ${part.id} is a circle with no partner, mid-row`
      : undefined;
  return !isCornerOuter(part, total) && !hasFacingCurve(part, parts)
    ? `P3 ${part.id} has a curve with no partner`
    : undefined;
}

function getCurveFaults(parts: Part[], total: number): string[] {
  const columns = getBands(parts).flatMap(getColumns);
  return parts
    .map((part) => getCurveFault(part, { parts, columns, total }))
    .filter((fault): fault is string => !!fault);
}

/** P7 no blank: a tonal tile has its motif. */
const getBlankFaults = (parts: Part[]): string[] =>
  parts
    .filter((part) => part.source.kind === 'tile' && !part.symbol && !part.tileSymbol)
    .map((part) => `P7 ${part.id} is a blank tile`);

/** Every fault of the geometry checks (P1, P2, P3, P7) for a row's parts at the row's width; empty when it passes. */
const getFaults = (parts: Part[], total: number): string[] => [
  ...getEdgeFaults(parts),
  ...getGutterFaults(parts),
  ...getCurveFaults(parts, total),
  ...getBlankFaults(parts)
];

if (typeof module !== 'undefined') module.exports = { getBands, getColumns, getFaults, isRound };
