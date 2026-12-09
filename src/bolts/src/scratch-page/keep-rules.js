// caps: none
// Scratch keep rules: a thought keeps itself when it has sub-bullets, was edited after it was written, was written
// twice, names a day, or carries a reason in its stamp (keptReason or because). Facts the caller knows are passed in:
// editedAt (ISO time of the last edit) and namesDay (date finding is another bolt). The result is the first reason
// that applies, or null; never a number. Pure (tested in Node: test/scratch-page/keep-rules.test.js).
const { getRepeatedTexts, normalizeThoughtText } = require('./repeated-thoughts.js');

/** @typedef {import('./scratch-page.js').Day} Day */
/** @typedef {import('./scratch-page.js').Thought} Thought */
/** @typedef {{ editedAt?: string|null, isRepeated?: boolean, namesDay?: boolean }} Signals */
/** @typedef {'sub-bullets'|'edited'|'twice'|'names-a-day'|'stamp'} KeepReason */

/** @param {Thought} thought @param {Signals} signals
 * @returns {KeepReason|null} why the thought keeps itself, or null for a plain thought */
function getKeepReason(thought, signals) {
  const written = thought.stamp && thought.stamp.written;
  if ((thought.points || []).length > 1) return 'sub-bullets';
  if (signals.editedAt && written && signals.editedAt > written) return 'edited';
  if (signals.isRepeated) return 'twice';
  if (signals.namesDay) return 'names-a-day';
  if (thought.stamp && (thought.stamp.keptReason || thought.stamp.because)) return 'stamp';
  return null;
}

/** @param {Day[]} days the page's days
 * @param {{ getEditedAt?: (thought: Thought) => string|null, namesDay?: (thought: Thought) => boolean }} [options]
 * @returns {(thought: Thought) => boolean} the kept predicate that month-folds.js and the rest rules take */
function makeKeptCheck(days, options = {}) {
  const repeated = getRepeatedTexts(days);
  return (thought) =>
    getKeepReason(thought, {
      editedAt: options.getEditedAt ? options.getEditedAt(thought) : null,
      isRepeated: repeated.has(normalizeThoughtText(thought.text)),
      namesDay: options.namesDay ? options.namesDay(thought) : false
    }) !== null;
}

if (typeof module !== 'undefined') {
  module.exports = { getKeepReason, makeKeptCheck };
}
