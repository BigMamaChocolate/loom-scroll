// caps: none
// Scratch label: a label on a Scratch thought is a real Obsidian tag at the end of its bullet text:
//   - A card idea #idea          a Todo is also a checkbox:   - [ ] Buy CPAP filters #todo   (ticked: [x])
// The tag comes before the hidden stamp comment (scratch-stamp.js). A label counts only when its tag is in the list the
// reader is given (case does not matter); any other trailing tag stays in the words. Pure (tested in Node:
// test/scratch-page/scratch-label.test.js).

/** @typedef {{ text: string, label: string|null, done: boolean|null }} LabelParts
 * (label: the tag in lower case; done: null unless the label is Todo) */

const DEFAULT_LABEL_NAMES = ['Todo', 'Buy', 'Idea', 'Later'];
const TODO_TAG = 'todo';
const DEFAULT_TAGS = DEFAULT_LABEL_NAMES.map((name) => name.toLowerCase());
const TRAILING_TAG = /^(.*\S)[ \t]+#([\p{L}\p{N}_-]+)$/u;
const CHECKBOX = /^\[([ xX])\][ \t]+(.*\S)$/;

/** @param {string} name @returns {string} the tag for a label name: lower case, words joined by a dash ('' if none) */
function toTag(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_-]/gu, '');
}

/** @param {string} text a thought's bullet text without its stamp @param {string[]} tags the tags that are labels
 * @returns {LabelParts} the words, the label (null when the text has none) and the Todo's ticked state */
function splitLabel(text, tags) {
  const found = TRAILING_TAG.exec(text);
  const label = found ? found[2].toLowerCase() : null;
  if (!found || !tags.includes(label)) return { text, label: null, done: null };
  if (label !== TODO_TAG) return { text: found[1], label, done: null };
  const box = CHECKBOX.exec(found[1]);
  return box ? { text: box[2], label, done: box[1] !== ' ' } : { text: found[1], label, done: false };
}

/** @param {LabelParts} parts @returns {string} the bullet text: the checkbox (Todo only), the words, then the tag */
function joinLabel(parts) {
  if (!parts.label) return parts.text;
  const box = parts.label === TODO_TAG ? `${parts.done ? '[x]' : '[ ]'} ` : '';
  return `${box}${parts.text} #${parts.label}`;
}

if (typeof module !== 'undefined') {
  module.exports = { DEFAULT_LABEL_NAMES, DEFAULT_TAGS, TODO_TAG, toTag, splitLabel, joinLabel };
}
