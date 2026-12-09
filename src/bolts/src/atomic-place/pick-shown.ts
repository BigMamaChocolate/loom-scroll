// caps: none
// Bolts (pure): which near notes the judge is shown. Ports the `shown` lines of _place in dev/engine/zk.py: the index
// hits at or above the candidate floor, best first; and an existing note with exactly this title or alias goes first
// even when it is under the floor.
// pickShown({ hits, exact, candidateFloor }) -> [{ rel, score }]
//   hits: [{ rel, score }] from the index; exact: { rel, score } or null
// Tested in Node (test/atomic-place/pick-shown.test.js).

type Near = { rel: string; score: number };

function pickShown(options: { hits: Near[]; exact: Near | null; candidateFloor: number }): Near[] {
  const shown = options.hits
    .filter((hit) => hit.score >= options.candidateFloor)
    .map((hit) => ({ rel: hit.rel, score: hit.score }));
  const { exact } = options;
  if (exact && shown.every((note) => note.rel !== exact.rel)) shown.unshift({ rel: exact.rel, score: exact.score });
  return shown;
}

if (typeof module !== 'undefined') module.exports = { pickShown };
