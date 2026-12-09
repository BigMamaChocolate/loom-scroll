// caps: none
// Tapestry (view): Home: which Motifs the tides above just showed (design law 67: none comes back within three
// screens). The Pattern keeps that for the Motifs it deals (home-tides-pattern.ts); a tide that tries other Motifs (its
// dealt one did not hold the cards at this width, or a liked video needed a big part: home-tides-rows.ts getShaped)
// puts the ones shown lately last in its list, so they are used only when no other holds the cards.
//   makeRecentMotifs(room) -> { getAvoid(top), note(key, bottom) }: the keys whose last bottom is within `room` px
//     above `top`
//   sortFreshFirst(keys, avoid) -> the keys not in `avoid` first, then the rest, each in its order
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tides-recent.test.js.

/** The bottoms (px from the first tide's top) of the Motifs shown, and which are still within `room` of a top. */
function makeRecentMotifs(room: number) {
  const bottoms = new Map<string, number>();
  return {
    getAvoid: (top: number): string[] => [...bottoms].filter(([, bottom]) => top - bottom < room).map(([key]) => key),
    note: (key: string, bottom: number): void => {
      bottoms.set(key, bottom);
    }
  };
}

/** The Motifs not to avoid first, then the avoided ones, each group in its own order. */
function sortFreshFirst(keys: string[], avoid: string[]): string[] {
  return [...keys.filter((key) => !avoid.includes(key)), ...keys.filter((key) => avoid.includes(key))];
}

if (typeof module !== 'undefined') module.exports = { makeRecentMotifs, sortFreshFirst };
