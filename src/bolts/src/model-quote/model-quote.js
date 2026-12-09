// caps: none
// Bolts (model) helper: is a quote the model gave really in the note? Word for word, but case, bold marks, curly
// versus straight quote marks, dashes and spacing do not matter.
// getLoomQuoteIsIn(text, quote) -> boolean (a quote under 6 characters never counts)
// getLoomQuoteLine(text, quote) -> the 1-based line of the note the quote starts on, 0 when it is not there
// kit requires (dev/tools/to-modules.js)
const QUOTE_MIN_CHARS = 6;

/** @param {any} value @returns {string} */
const getLoomQuoteNorm = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** @param {any} text @param {any} quote */
function getLoomQuoteIsIn(text, quote) {
  const wanted = getLoomQuoteNorm(quote).replace(/^["'\s]+|["'\s.…]+$/g, '');
  return wanted.length >= QUOTE_MIN_CHARS && getLoomQuoteNorm(text).includes(wanted);
}

/** @param {any} text @param {any} quote */
function getLoomQuoteLine(text, quote) {
  if (!getLoomQuoteIsIn(text, quote)) return 0;
  const wanted = getLoomQuoteNorm(quote).replace(/^["'\s]+|["'\s.…]+$/g, '');
  const lines = String(text || '').split(/\r?\n/);
  const first = lines.findIndex((line) => getLoomQuoteNorm(line).includes(wanted));
  return first < 0 ? 0 : first + 1;
}

if (typeof module !== 'undefined') module.exports = { getLoomQuoteIsIn, getLoomQuoteLine };
