// caps: none
// Scratch line marks: what a thought's line says beyond its words, read from the text and the stamp. box: the
// markdown task box on the bullet ('[ ]' empty, '[x]'/'[X]' tick, '[-]' cross, else none; with or without #todo);
// isTodo: the #todo label; keptForMe: the stamp field of that name (an ISO time); letter: the stamp field "letter"
// (A-Z); answers: X when the words start "X) " (the answer to letter X on that day). words: the line without its box.
// Pure (tested in Node: test/scratch-page/line-marks.test.js).

/** @typedef {import('./scratch-page.js').Thought} Thought */
/** @typedef {{ box: 'none'|'empty'|'tick'|'cross', isTodo: boolean, keptForMe: string|null, letter: string|null,
 * answers: string|null, words: string }} LineMarks */

const BOX_AT_START = /^\[([ xX-])\][ \t]+/;
const RAW_BOX = /^[-*+][ \t]+\[([ xX-])\](?:[ \t]|$)/;
const ANSWER = /^([A-Z])\)[ \t]/;
const LETTER = /^[A-Z]$/;
const BOX_NAMES = { ' ': 'empty', x: 'tick', X: 'tick', '-': 'cross' };

/** @param {Thought} thought @returns {'none'|'empty'|'tick'|'cross'} the box on the thought's top line */
function getBox(thought) {
  const found = RAW_BOX.exec(thought.lines[0] || '');
  return found ? BOX_NAMES[found[1]] : 'none';
}

/** @param {Thought} thought @returns {LineMarks} the marks of the thought's line */
function getLineMarks(thought) {
  const words = thought.text.replace(BOX_AT_START, '');
  const stamp = /** @type {Record<string, any>} */ (thought.stamp || {});
  const answer = ANSWER.exec(words);
  const kept = typeof stamp.keptForMe === 'string' && stamp.keptForMe ? stamp.keptForMe : null;
  const letter = typeof stamp.letter === 'string' && LETTER.test(stamp.letter) ? stamp.letter : null;
  return {
    box: getBox(thought),
    isTodo: thought.label === 'todo',
    keptForMe: kept,
    letter,
    answers: answer ? answer[1] : null,
    words
  };
}

if (typeof module !== 'undefined') {
  module.exports = { getLineMarks };
}
