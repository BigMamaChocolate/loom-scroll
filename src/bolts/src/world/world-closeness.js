// caps: none
'use strict';
// How close a canon line is to a query, by meaning or by words. With an embedder the query is a unit vector and the
// closeness is its cosine with the line's vector. With none (Anthropic or Other without Ollama on the PC, a phone) the
// query is a WordsQuery and the closeness comes from the atomic index's word scores (atomic-index/word-scores.ts).
// A word score is not a cosine, so it is laid onto the vector scale through the two scales' own floors
// (atomic-place/place-floors.ts): a words candidate floor lands on the vector candidate floor and a words merge floor
// on the vector merge floor. Every threshold of the world then keeps meaning the same thing.
// getCloseness(query, vec, entry) -> 0..1; entry is { title, text }
// Tested in Node (test/world/world-closeness.test.js).
const { searchWords } = require('../atomic-index/word-scores.ts');
const { getFloors } = require('../atomic-place/place-floors.ts');
const { vcDot } = require('../vector-cache/vector-cache.ts');

/** A query to be scored by words: what stands in for a vector when no embedder answers. */
class WordsQuery {
  /** @param {string} text */
  constructor(text) {
    this.text = String(text || '');
    this.isWords = true;
  }
}

/** @param {unknown} query @returns {boolean} true for a query that is scored by words */
function getIsWordsQuery(query) {
  return !!query && /** @type {any} */ (query).isWords === true;
}

/** @param {{ from: number[], to: number[] }} span the two ranges @param {number} value inside the first
 * @returns {number} the value laid from the first range onto the second in a straight line */
function getMapped(span, value) {
  const [fromLow, fromHigh] = span.from;
  const [toLow, toHigh] = span.to;
  return toLow + ((value - fromLow) / (fromHigh - fromLow)) * (toHigh - toLow);
}

/** @param {number} score a word score, 0..1 @returns {number} the same closeness on the vector scale, 0..1 */
function getWordsAsVectorScale(score) {
  const words = getFloors('words');
  const vector = getFloors('vector');
  if (score <= 0) return 0;
  if (score < words.candidate) return getMapped({ from: [0, words.candidate], to: [0, vector.candidate] }, score);
  if (score < words.merge) {
    return getMapped({ from: [words.candidate, words.merge], to: [vector.candidate, vector.merge] }, score);
  }
  return Math.min(1, getMapped({ from: [words.merge, 1], to: [vector.merge, 1] }, score));
}

/**
 * @param {any} query a unit vector, or a WordsQuery
 * @param {any} vec the line's vector (not needed for a WordsQuery)
 * @param {{ title: string, text: string }} entry the line, for scoring by words
 * @returns {number} how close the line is to the query on the vector scale: 0 with no vector
 */
function getCloseness(query, vec, entry) {
  if (getIsWordsQuery(query)) {
    const hit = searchWords(query.text, [{ rel: entry.title, title: entry.title, text: entry.text }], { k: 1 })[0];
    return hit ? getWordsAsVectorScale(hit.score) : 0;
  }
  return vec ? vcDot(query, vec) : 0;
}

if (typeof module !== 'undefined') {
  module.exports = { WordsQuery, getIsWordsQuery, getCloseness, getWordsAsVectorScale };
}
