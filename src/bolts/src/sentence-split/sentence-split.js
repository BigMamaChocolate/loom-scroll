// caps: none
// Bolts (pure): getSentences(text) -> [string]    the text cut after . ! or ? and the blank space that follows it;
// the mark stays on its sentence and the blank space is dropped. Text with no such gap comes back as one piece.
const SENTENCE_END = /[.!?]\s+/g;

/** @param {string} text @returns {string[]} */
function getSentences(text) {
  const sentences = [];
  let from = 0;
  for (const gap of text.matchAll(SENTENCE_END)) {
    sentences.push(text.slice(from, gap.index + 1));
    from = gap.index + gap[0].length;
  }
  sentences.push(text.slice(from));
  return sentences;
}

if (typeof module !== 'undefined') module.exports = { getSentences };
