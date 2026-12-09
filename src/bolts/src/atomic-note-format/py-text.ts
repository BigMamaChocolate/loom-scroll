// caps: none
// Bolts (pure): string helpers that behave like Python's, so the note formats ported from dev/engine/zk.py come out
// the same. Python white space (str.split(), \s) is wider than JavaScript's (it includes \x1c-\x1f and \x85, and has no
// byte order mark); Python cuts text by characters, JavaScript by 16-bit halves; Python rounds .5 to the even number.
// PY_SPACE_CLASS (a regex class source), stripSpace(text), stripChars(text, chars), stripStart, stripEnd,
// splitWords(text), takeChars(text, count), countChars(text), makeFirstUpper(text), roundHalfToEven(number)
// Tested in Node (test/atomic-note-format/py-text.test.js).
const PY_SPACE_CLASS =
  '[\\t\\n\\v\\f\\r \\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]';
const LEADING_SPACE = new RegExp(`^${PY_SPACE_CLASS}+`);
const TRAILING_SPACE = new RegExp(`${PY_SPACE_CLASS}+$`);
const SPACE_RUN = new RegExp(`${PY_SPACE_CLASS}+`);
const HALF_ROUNDS_TO_EVEN = 0.5;
const EVEN_DIVISOR = 2;

/** Python's text.strip(): no white space at either end. */
function stripSpace(text: string): string {
  return text.replace(LEADING_SPACE, '').replace(TRAILING_SPACE, '');
}

/** Python's text.lstrip(chars): drops leading characters that appear in `chars`. */
function stripStart(text: string, chars: string): string {
  const drop = new Set(Array.from(chars));
  const letters = Array.from(text);
  let first = 0;
  while (first < letters.length && drop.has(letters[first])) first++;
  return letters.slice(first).join('');
}

/** Python's text.rstrip(chars): drops trailing characters that appear in `chars`. */
function stripEnd(text: string, chars: string): string {
  const drop = new Set(Array.from(chars));
  const letters = Array.from(text);
  let last = letters.length;
  while (last > 0 && drop.has(letters[last - 1])) last--;
  return letters.slice(0, last).join('');
}

/** Python's text.strip(chars): drops characters that appear in `chars` at both ends. */
function stripChars(text: string, chars: string): string {
  return stripEnd(stripStart(text, chars), chars);
}

/** Python's text.split(): the words between runs of white space, no empty ones. */
function splitWords(text: string): string[] {
  return text.split(SPACE_RUN).filter(Boolean);
}

/** The first `count` characters (an emoji counts once, as in Python). */
function takeChars(text: string, count: number): string {
  return Array.from(text).slice(0, count).join('');
}

/** Python's len(text): characters, not 16-bit halves. */
function countChars(text: string): number {
  return Array.from(text).length;
}

/** Python's text[0].upper() + text[1:]. */
function makeFirstUpper(text: string): string {
  const [first = '', ...rest] = Array.from(text);
  return first.toUpperCase() + rest.join('');
}

/** Python's round(number): halves go to the even whole number (2.5 -> 2, 3.5 -> 4). */
function roundHalfToEven(number: number): number {
  const floor = Math.floor(number);
  const difference = number - floor;
  if (difference !== HALF_ROUNDS_TO_EVEN) return Math.round(number);
  return floor % EVEN_DIVISOR === 0 ? floor : floor + 1;
}

if (typeof module !== 'undefined') {
  module.exports = {
    PY_SPACE_CLASS,
    stripSpace,
    stripChars,
    stripStart,
    stripEnd,
    splitWords,
    takeChars,
    countChars,
    makeFirstUpper,
    roundHalfToEven
  };
}
