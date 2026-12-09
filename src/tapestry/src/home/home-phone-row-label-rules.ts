// caps: none
// Tapestry (view): Home, the phone's row label that only repeats its card (a row labelled "Look back" above a card
// labelled "Look back"). Pure: no Obsidian, no DOM. The view hides such a label and its subtext
// (home-phone-row-label.ts).
// Tested in Node: tapestry/test/home/home-phone-row-label-rules.test.js.

const clean = (text: string): string => text.replace(/\s+/g, ' ').trim().toLowerCase();

// Small words a near repeat may add or drop ("Since you looked" over "Since you last looked"); ignored when comparing.
const FILLER = new Set(['the', 'a', 'an', 'last']);

// The words that carry the label; a label made only of filler words keeps them, so it is never read as empty.
const getCore = (text: string): string => {
  const plain = clean(text),
    words = plain.split(' ').filter((word) => !FILLER.has(word));
  return words.length > 0 ? words.join(' ') : plain;
};

/** @param rowLabel the row's label text @param cardLabels the label of each card in the row
 * @returns {boolean} the row label says what every labelled card in the row already says
 * (case, spaces and small words like "last" ignored) */
function isRowLabelRepeated(rowLabel: string, cardLabels: string[]): boolean {
  const row = getCore(rowLabel || ''),
    cards = cardLabels.map((label) => getCore(label || '')).filter(Boolean);
  return !!row && cards.length > 0 && cards.every((label) => label === row);
}

if (typeof module !== 'undefined') module.exports = { isRowLabelRepeated };
