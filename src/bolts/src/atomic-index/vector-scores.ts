// caps: none
// Bolts (pure): the vector scale of the atomic notes index. Notes hold unit vectors; the query is made unit here, so
// the score is cosine similarity.
// searchVectors(query, entries, { k, exclude? }) -> [{ rel, score, scale: 'vector' }], closest first
// getSimilarity(noteVector, query) -> number
// Tested in Node (test/atomic-index/vector-scores.test.js).
const { vcDot, getVcUnit } = require('../vector-cache/vector-cache.ts');

/** One hit of an index search. `scale` says what the score means. */
interface VectorHit {
  rel: string;
  score: number;
  scale: 'vector' | 'words';
}

/** @returns {number} cosine similarity of a note's unit vector and any query vector (0 when the query is all zeros) */
function getSimilarity(noteVector: ArrayLike<number>, query: ArrayLike<number>): number {
  return vcDot(noteVector, getVcUnit(query));
}

/** @returns {VectorHit[]} at most k notes closest to the query vector */
function searchVectors(
  query: ArrayLike<number>,
  entries: Array<{ rel: string; vector: ArrayLike<number> }>,
  options: { k: number; exclude?: string[] }
): VectorHit[] {
  const unitQuery = getVcUnit(query);
  const skipped = new Set(options.exclude || []);
  const hits: VectorHit[] = [];
  for (const entry of entries) {
    if (skipped.has(entry.rel)) continue;
    hits.push({ rel: entry.rel, score: vcDot(entry.vector, unitQuery), scale: 'vector' });
  }
  hits.sort((left, right) => right.score - left.score);
  return hits.slice(0, Math.max(0, options.k));
}

if (typeof module !== 'undefined') module.exports = { searchVectors, getSimilarity };
