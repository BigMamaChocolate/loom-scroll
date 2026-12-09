// caps: none
// Shuttle (mapping): how many sentences a line holds. A sentence ends at . ! or ? followed by blank space; text with
// no such gap is one sentence. The one-thing shell uses it to tell one thing ("Who is Milo?") from several.
// getSentenceCount(text) -> number
// Test: dev/loom/shuttle/test/view-models/sentence-count.test.js
const { getSentences } = require('../../../bolts/src/sentence-split/sentence-split.js');

/** @param {string} text @returns {number} */
function getSentenceCount(text: string): number {
  return getSentences(text).length;
}

if (typeof module !== 'undefined') module.exports = { getSentenceCount };
