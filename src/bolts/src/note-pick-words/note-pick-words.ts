// caps: none
// Picking notes by the question's own words, for when there are no embeddings (a phone, a cloud AI without Ollama).
// Pure: a question and a list of notes in, the best few notes out. Cruder than search by meaning: a note that says the
// same thing in other words is not found.

/** One note as the picker sees it. */
interface PickNote {
  path: string;
  title: string;
  text: string;
}

const PICK_TITLE_WEIGHT = 3; // a question word in a note's name counts this much more than one in its body
const PICK_REPEAT_WEIGHT = 0.1; // repeats of a word in the body count a little, up to PICK_REPEAT_MAX
const PICK_REPEAT_MAX = 10;
const PICK_MIN_WORD = 3; // shorter words are not worth matching, unless they are numbers
const PICK_MIN_NUMBER = 2;
const PICK_STOP = new Set(
  (
    'tell about what who whom where when why how does did doing can could would will you your the are was ' +
    'were there this that these those have has had with from into them they their than then say said talk ' +
    'know like look give show please more some any anything something and for not but all out our'
  ).split(' ')
);

/** @param {string} word @returns {string} the word with a plain plural taken off (vendors -> vendor) */
function getSingle(word: string): string {
  return word.length > PICK_MIN_WORD + 1 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

/** @param {string} text @returns {string[]} the words of a text: lower case, plural taken off, repeats kept */
function getRawWords(text: string): string[] {
  const found = String(text || '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu);
  return (found || []).map(getSingle);
}

/** @param {string} question @returns {string[]} the question's words worth matching, each once, in order */
function getPickWords(question: string): string[] {
  const kept = getRawWords(question).filter((word) => {
    const isNumber = /^\d/.test(word);
    return (isNumber ? word.length >= PICK_MIN_NUMBER : word.length >= PICK_MIN_WORD) && !PICK_STOP.has(word);
  });
  return [...new Set(kept)];
}

/** @returns {number} how well a note fits the question's words (0: no word shared) */
function getNoteScore(words: string[], note: PickNote): number {
  const titleWords = new Set(getRawWords(note.title));
  const bodyCount = new Map<string, number>();
  for (const word of getRawWords(note.text)) bodyCount.set(word, (bodyCount.get(word) || 0) + 1);
  let score = 0;
  for (const word of words) {
    const repeats = Math.min(bodyCount.get(word) || 0, PICK_REPEAT_MAX);
    if (titleWords.has(word)) score += PICK_TITLE_WEIGHT;
    if (repeats) score += 1 + PICK_REPEAT_WEIGHT * repeats;
  }
  return score;
}

/**
 * The best notes for a question by shared words. Title hits count more than body hits; stop words and very short words
 * are skipped; notes sharing nothing are left out; equal scores keep the order given.
 * @param {string} question @param {PickNote[]} notes @param {number} limit
 * @returns {PickNote[]} at most `limit` of the given notes, best first
 */
function getNotePickWords(question: string, notes: PickNote[], limit: number): PickNote[] {
  const words = getPickWords(question);
  if (!words.length) return [];
  const scored = notes.map((note, order) => ({ note, order, score: getNoteScore(words, note) }));
  const fitting = scored.filter((entry) => entry.score > 0);
  fitting.sort((left, right) => right.score - left.score || left.order - right.order);
  return fitting.slice(0, Math.max(0, limit)).map((entry) => entry.note);
}

// the most one question word can add to one note's score: in the name, and in the body at the repeat limit
const PICK_MAX_WORD_SCORE = PICK_TITLE_WEIGHT + 1 + PICK_REPEAT_WEIGHT * PICK_REPEAT_MAX;

if (typeof module !== 'undefined')
  module.exports = { getNotePickWords, getPickWords, getNoteScore, PICK_MAX_WORD_SCORE };
