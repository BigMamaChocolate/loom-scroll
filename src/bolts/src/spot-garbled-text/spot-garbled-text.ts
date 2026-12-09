// caps: none
// Does a screenshot's text look like a garbled mess? Only obvious damage is flagged, never typos: no text at all,
// broken characters, accented letters read the wrong way (UTF-8 as Latin-1), hidden control characters, mostly
// symbols, or one very long run of letters. The user still looks at every note; this only adds a warning line.
// checkShotText(text) -> { isGarbled: boolean, reason: string } (reason is plain words, '' when fine)
const MIN_CHARS_FOR_SYMBOL_CHECK = 6;
const MIN_WORD_SHARE = 0.5;
const LONG_RUN_LETTERS = 25;
const REPLACEMENT_CHARACTER = /�/;
const MOJIBAKE = /Ã[\u0080-¿]|â€|Â[\u0080-¿]/;
const CONTROL_CHARACTER = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/gu;
// Only scripts that put spaces between words: Chinese and Japanese lines are long runs of real letters.
const SPACED_LETTER = String.raw`[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]`;
const LONG_LETTER_RUN = new RegExp(`^${SPACED_LETTER}{${LONG_RUN_LETTERS},}$`, 'u');

const FINE = { isGarbled: false, reason: '' };
const makeGarbled = (reason: string) => ({ isGarbled: true, reason });

/** The share of the non-space characters that are letters or digits (1 when there are none to judge). */
function getWordShare(text: string): number {
  const visible = text.replace(/\s/g, '');
  if (visible.length < MIN_CHARS_FOR_SYMBOL_CHECK) return 1;
  return (visible.match(LETTER_OR_DIGIT) || []).length / visible.length;
}

function checkShotText(text: unknown): { isGarbled: boolean; reason: string } {
  if (typeof text !== 'string' || !text.trim()) return makeGarbled('No text came through.');
  if (REPLACEMENT_CHARACTER.test(text)) return makeGarbled('Some characters are broken (shown as �).');
  if (MOJIBAKE.test(text)) return makeGarbled('Accented letters look like they were read the wrong way.');
  if (CONTROL_CHARACTER.test(text)) return makeGarbled('The text has hidden control characters.');
  if (getWordShare(text) < MIN_WORD_SHARE) return makeGarbled('Mostly symbols, not words.');
  if (text.split(/\s+/).some((word) => LONG_LETTER_RUN.test(word)))
    return makeGarbled('A very long run of letters with no words.');
  return FINE;
}

if (typeof module !== 'undefined') module.exports = { checkShotText };
