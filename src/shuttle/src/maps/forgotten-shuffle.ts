// caps: none
// Shuttle: the seeded shuffles of the forgotten scroll (forgotten-map.ts). Pure: a seed in, an order out. The same seed
// always gives the same order, so a redraw inside one open of Home moves nothing; a new seed (one per open, made by the
// host) gives a new order.
// getSeeded(seed)(text)                   -> what the seed makes of a text (a hash, kept per seed: a refresh
//                                            hashes each path once)
// getByRank(rank)                         -> a sort compare by that rank, ties by text
// getShuffled(findings, seed)             -> the findings in the seed's order
// getShuffledByDay(findings, lastShown, seed)
//                                         -> by the calendar day each was last shown, the older day first, the seed's
//                                            order inside a day
// getNextRound(order, seed, round)        -> the notes again as their own shuffle for that round
// getWithoutRepeat(round, previousLast, isMedia)
//                                         -> the note that ended the round before (previousLast, a path) never starts
//                                            this one
// Tested in Node (test/maps/forgotten-fresh-shuffle.test.js, forgotten-map.test.js).
// kit requires (dev/tools/to-modules.js)
const { loomHash } = require('../../../bolts/src/hash/hash.ts');
const { ktDay } = require('../../../bolts/src/text/text.ts');

const MAX_SEEDS_KEPT = 16;

// (what a seed makes of a path is the same every time: kept per seed, a few seeds at once, as rounds ask for several)
const RANKS = new Map<string, Map<string, string>>();
const getSeeded = (seed: string) => {
  let byText = RANKS.get(seed);
  if (!byText) {
    if (RANKS.size >= MAX_SEEDS_KEPT) RANKS.clear();
    byText = new Map<string, string>();
    RANKS.set(seed, byText);
  }
  const kept = byText;
  return (text: string) => {
    let rank = kept.get(text);
    if (rank === undefined) {
      rank = loomHash(seed + '|' + text);
      kept.set(text, rank);
    }
    return rank;
  };
};

const getByRank = (rank: (text: string) => string) => (first: string, second: string) =>
  rank(first) < rank(second) ? -1 : rank(first) > rank(second) ? 1 : first < second ? -1 : first > second ? 1 : 0;

function getShuffled(findings: any[], seed: string): any[] {
  const byPath = getByRank(getSeeded(seed));
  return findings.slice().sort((first, second) => byPath(first.data.path, second.data.path));
}

function getShuffledByDay(findings: any[], lastShown: Record<string, string>, seed: string): any[] {
  const days = new Map<string, any[]>();
  for (const found of findings) {
    const day = ktDay(new Date(lastShown[found.data.path]));
    if (!days.has(day)) days.set(day, []);
    days.get(day)!.push(found);
  }
  return [...days.keys()].sort().flatMap((day) => getShuffled(days.get(day)!, seed));
}

const getNextRound = (order: any[], seed: string, round: number): any[] => getShuffled(order, seed + '|round' + round);

/** The round with another note of the same kind (picture or not) swapped into the first place when the note that
 *  ended the round before would start this one (the picture and text seats of the tides stay as dealt). */
function getWithoutRepeat(round: any[], previousLast: string | undefined, isMedia: (found: any) => boolean): any[] {
  if (!round.length || round[0].data.path !== previousLast) return round;
  const other = round.findIndex((found, index) => index > 0 && isMedia(found) === isMedia(round[0]));
  if (other < 0) return round;
  const out = round.slice();
  [out[0], out[other]] = [out[other], out[0]];
  return out;
}

if (typeof module !== 'undefined')
  module.exports = { getSeeded, getByRank, getShuffled, getShuffledByDay, getNextRound, getWithoutRepeat };
