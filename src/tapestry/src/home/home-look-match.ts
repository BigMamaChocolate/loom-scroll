// caps: none
// Tapestry (view): Home: the deterministic matcher, which layout (shape set) a row gets (Fable review §1, §6). The
// try order is a rule of the table (MATCH_ORDER in home-look-rule-table.ts): the board recipe first, then
// the other candidates in an order seeded from the row's card ids and the width class, then plain boxes. The first
// that passes the row checks is used; when none passes, the plain boxes. Same cards at the same width give
// the same layout, on every rebuild and resize; another width class gives a stable, maybe different one.
// getSeed(ids, total) -> number; getSeededOrder(items, seed) -> items in a stable shuffled order;
// matchLayout(candidates, { ids, total, isPass }) -> the chosen { id, kind, parts }. A candidate is
// { id, kind: 'board'|'seeded'|'plain', get() -> Part[] }; parts are made only when tried.
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-look-match.test.js.
const { MATCH_ORDER, MATCH_WIDTH_STEP } = require('./home-look-rule-table.ts');

type Kind = 'board' | 'seeded' | 'plain';
type Candidate<P> = { id: string; kind: Kind; get: () => P[] };
type Chosen<P> = { id: string; kind: Kind; parts: P[] };
type MatchOptions<P> = { ids: string[]; total: number; isPass: (parts: P[]) => boolean };

const FNV_START = 2166136261;
const FNV_PRIME = 16777619;
const UINT = 4294967296;

/** The width class: a few pixels of resize keep the layout, a different window size may change it. */
const getWidthClass = (total: number): number => Math.round(total / MATCH_WIDTH_STEP);

/** FNV-1a of the card ids and the width class: the same row at the same width always gives the same number. */
function getSeed(ids: string[], total: number): number {
  const text = ids.join('|') + '@' + getWidthClass(total);
  let hash = FNV_START;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash;
}

// mulberry32's constants (its step, three shifts and its odd mixer)
const MULBERRY = { step: 0x6d2b79f5, shiftA: 15, shiftB: 7, shiftC: 14, odd: 61 };

/** A small seeded random source (mulberry32), numbers in [0, 1). */
function getRandom(seed: number): () => number {
  const { step, shiftA, shiftB, shiftC, odd } = MULBERRY;
  let state = seed >>> 0;
  return () => {
    state = (state + step) >>> 0;
    let mixed = Math.imul(state ^ (state >>> shiftA), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> shiftB), odd | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> shiftC)) >>> 0) / UINT;
  };
}

/** The items in a stable shuffled order (Fisher-Yates on the seeded source); the input is left as it is. */
function getSeededOrder<T>(items: T[], seed: number): T[] {
  const out = items.slice(),
    random = getRandom(seed);
  for (let index = out.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [out[index], out[swap]] = [out[swap], out[index]];
  }
  return out;
}

/** The candidates in the table's try order: board ones as listed, seeded ones shuffled by the seed, plain last. */
function getTryOrder<P>(candidates: Candidate<P>[], seed: number): Candidate<P>[] {
  return MATCH_ORDER.flatMap((kind: Kind) => {
    const ofKind = candidates.filter((candidate) => candidate.kind === kind);
    return kind === 'seeded' ? getSeededOrder(ofKind, seed) : ofKind;
  });
}

/** The first candidate in the try order that passes; none passing gives the last plain one that has parts,
 *  else the first tried. */
function matchLayout<P>(candidates: Candidate<P>[], options: MatchOptions<P>): Chosen<P> {
  const tried: Chosen<P>[] = [];
  for (const candidate of getTryOrder(candidates, getSeed(options.ids, options.total))) {
    const chosen = { id: candidate.id, kind: candidate.kind, parts: candidate.get() };
    // (a candidate other than the board with nothing in it would drop the row's cards: never chosen)
    if (!chosen.parts.length && chosen.kind !== 'board') continue;
    if (options.isPass(chosen.parts)) return chosen;
    tried.push(chosen);
  }
  const plain = tried.filter((chosen) => chosen.kind === 'plain' && chosen.parts.length);
  return plain[plain.length - 1] ?? tried[0];
}

if (typeof module !== 'undefined') module.exports = { getSeed, getSeededOrder, getWidthClass, matchLayout };
