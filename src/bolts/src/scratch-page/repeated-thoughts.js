// caps: none
// Scratch repeated thoughts: the texts that were written twice on the page (case and spacing do not matter; empty
// thoughts never count). One of the keep rules (keep-rules.js). Pure (tested in Node:
// test/scratch-page/repeated-thoughts.test.js).

/** @typedef {import('./scratch-page.js').Day} Day */

/** @param {string} text @returns {string} the text in lower case with single spaces and no edge spaces */
function normalizeThoughtText(text) {
  return String(text || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** @param {Day[]} days the page's days @returns {Set<string>} normalized texts that appear on two or more thoughts */
function getRepeatedTexts(days) {
  const seen = new Set();
  const repeated = new Set();
  for (const day of days) {
    for (const item of day.items) {
      if (item.kind !== 'thought') continue;
      const text = normalizeThoughtText(/** @type {{ text: string }} */ (item).text);
      if (!text) continue;
      if (seen.has(text)) repeated.add(text);
      seen.add(text);
    }
  }
  return repeated;
}

if (typeof module !== 'undefined') {
  module.exports = { getRepeatedTexts, normalizeThoughtText };
}
