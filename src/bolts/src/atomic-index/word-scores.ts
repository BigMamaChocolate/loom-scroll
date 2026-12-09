// caps: none
// Bolts (pure): the words scale of the atomic notes index, for when no embedder answers (Anthropic, Other, a phone).
// searchWords(text, records, { k, exclude? }) -> [{ rel, score, scale: 'words' }], best first. Built on
// note-pick-words: a word in a note's name counts more than one in its body. score is 0..1: the share of the best
// a note could have scored for these words. Cruder than vectors: the same idea in other words is not found, so the
// filer's floors for this scale are its own, not the vector floors.
// Tested in Node (test/atomic-index/word-scores.test.js).
const { getPickWords, getNoteScore, PICK_MAX_WORD_SCORE } = require('../note-pick-words/note-pick-words.ts');

/** One hit of an index search. `scale` says what the score means. */
interface IndexHit {
  rel: string;
  score: number;
  scale: 'vector' | 'words';
}

/** @returns {IndexHit[]} at most k notes sharing words with the text, best first; equal scores keep the order given */
function searchWords(
  text: string,
  records: Array<{ rel: string; title: string; text: string }>,
  options: { k: number; exclude?: string[] }
): IndexHit[] {
  const words: string[] = getPickWords(text);
  if (!words.length) return [];
  const skipped = new Set(options.exclude || []);
  const best = words.length * PICK_MAX_WORD_SCORE;
  const scored = records
    .filter((record) => !skipped.has(record.rel))
    .map((record, order) => ({
      rel: record.rel,
      order,
      raw: getNoteScore(words, { path: record.rel, title: record.title, text: record.text }) as number
    }))
    .filter((entry) => entry.raw > 0);
  scored.sort((left, right) => right.raw - left.raw || left.order - right.order);
  return scored.slice(0, Math.max(0, options.k)).map((entry) => ({
    rel: entry.rel,
    score: Math.min(1, entry.raw / best),
    scale: 'words' as const
  }));
}

if (typeof module !== 'undefined') module.exports = { searchWords };
