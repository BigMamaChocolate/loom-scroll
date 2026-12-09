// caps: none
// Bolts (pure): how one piece of text is written as a YAML value, the way PyYAML decides it (allow_unicode on):
// plain when that reads back as the same text, single-quoted when it would read as something else (yes, 12:30, a date)
// or holds an indicator, double-quoted when it holds a control character. One known difference: text with a line
// break is always double-quoted (PyYAML wraps it in single quotes); the keys a note's front matter uses never hold one.
// formatScalar(text) -> the text as it appears after "key: " ; isPlainText(text) -> true when plain reads as text
// Tested in Node (test/atomic-note-format/yaml-scalar.test.js).

// YAML 1.1 resolvers of PyYAML: text matching any of these reads back as a bool, number, null or date
const NON_TEXT_PLAIN = [
  /^(?:yes|Yes|YES|no|No|NO|true|True|TRUE|false|False|FALSE|on|On|ON|off|Off|OFF)$/,
  /^(?:[-+]?(?:[0-9][0-9_]*)\.[0-9_]*(?:[eE][-+][0-9]+)?|\.[0-9][0-9_]*(?:[eE][-+][0-9]+)?)$/,
  /^(?:[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/,
  /^(?:[-+]?0b[0-1_]+|[-+]?0[0-7_]+|[-+]?(?:0|[1-9][0-9_]*)|[-+]?0x[0-9a-fA-F_]+|[-+]?[1-9][0-9_]*(?::[0-5]?[0-9])+)$/,
  /^(?:<<|~|null|Null|NULL|=|!|&|\*|)$/,
  /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  /^[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}(?:[Tt]|[ \t]+)[0-9]{1,2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]*)?(?:[ \t]*(?:Z|[-+][0-9]{1,2}(?::[0-9]{2})?))?$/
];
const FIRST_CHARACTER_INDICATORS = '#,[]{}&*!|>\'"%@`';
const WHITESPACE_AND_BREAKS = '\0 \t\r\n\x85  ';
const LINE_BREAKS = '\n\x85  ';
const ALWAYS_ESCAPED = '"\\\x85  ﻿';
const ESCAPES: Record<string, string> = {
  '\0': '0',
  '\x07': 'a',
  '\b': 'b',
  '\t': 't',
  '\n': 'n',
  '\x0b': 'v',
  '\f': 'f',
  '\r': 'r',
  '\x1b': 'e',
  '"': '"',
  '\\': '\\',
  '\x85': 'N',
  '\xa0': '_',
  ' ': 'L',
  ' ': 'P'
};
const HEX_RADIX = 16;
const SPACE_CODE = 0x20;
const TILDE_CODE = 0x7e;
const NO_BREAK_SPACE_CODE = 0xa0;
const LAST_BEFORE_SURROGATES = 0xd7ff;
const FIRST_PRIVATE_USE = 0xe000;
const LAST_BMP_CHARACTER = 0xfffd;
const FIRST_ASTRAL = 0x10000;
const LAST_UNICODE = 0x10ffff;
const ESCAPE_BY_SIZE = [
  { limit: 0xff, letter: 'x', width: 2 },
  { limit: 0xffff, letter: 'u', width: 4 },
  { limit: LAST_UNICODE, letter: 'U', width: 8 }
];

type ScalarFacts = { isPlainAllowed: boolean; isSingleAllowed: boolean; hasLineBreak: boolean };

function isPlainText(text: string): boolean {
  return !NON_TEXT_PLAIN.some((pattern) => pattern.test(text));
}

function getCode(character: string): number {
  return character.codePointAt(0) ?? 0;
}

/** True for what PyYAML writes unescaped in double quotes with allow_unicode: printable ASCII and the printable BMP. */
function isPrintableInDoubleQuotes(character: string): boolean {
  const code = getCode(character);
  if (code >= SPACE_CODE && code <= TILDE_CODE) return true;
  return (
    (code >= NO_BREAK_SPACE_CODE && code <= LAST_BEFORE_SURROGATES) ||
    (code >= FIRST_PRIVATE_USE && code <= LAST_BMP_CHARACTER)
  );
}

/** True for characters PyYAML allows in a plain or single-quoted scalar: also astral letters, never ﻿. */
function isPrintableCharacter(character: string): boolean {
  if (character === '\n' || character === '\x85') return true;
  const code = getCode(character);
  if (code >= SPACE_CODE && code <= TILDE_CODE) return true;
  if (character === '﻿') return false;
  if (code >= NO_BREAK_SPACE_CODE && code <= LAST_BEFORE_SURROGATES) return true;
  return (code >= FIRST_PRIVATE_USE && code <= LAST_BMP_CHARACTER) || (code >= FIRST_ASTRAL && code < LAST_UNICODE);
}

function isBreak(character: string | undefined): boolean {
  return character !== undefined && LINE_BREAKS.includes(character);
}

/** True when the character at `index` would be read as YAML syntax in a plain block scalar. */
function isIndicatorAt(letters: string[], index: number): boolean {
  const character = letters[index];
  const isLast = index >= letters.length - 1;
  const isFollowedBySpace = isLast || WHITESPACE_AND_BREAKS.includes(letters[index + 1]);
  if (index === 0)
    return FIRST_CHARACTER_INDICATORS.includes(character) || ('?:-'.includes(character) && isFollowedBySpace);
  const isPrecededBySpace = WHITESPACE_AND_BREAKS.includes(letters[index - 1]);
  return (character === ':' && isFollowedBySpace) || (character === '#' && isPrecededBySpace);
}

/** What PyYAML's analyze_scalar learns about the text, for a value in block context. */
function getScalarFacts(text: string): ScalarFacts {
  const letters = Array.from(text);
  const hasDashes = text.startsWith('---') || text.startsWith('...');
  const hasIndicator = hasDashes || letters.some((character, index) => isIndicatorAt(letters, index));
  const hasLineBreak = letters.some(isBreak);
  const hasSpecial = !letters.every(isPrintableCharacter);
  const edges = [letters[0], letters[letters.length - 1]];
  const hasEdgeSpace = edges.some((character) => character === ' ' || isBreak(character));
  const hasBreakSpace = letters.some((character, index) => character === ' ' && isBreak(letters[index - 1]));
  const hasSpaceBreak = letters.some((character, index) => isBreak(character) && letters[index - 1] === ' ');
  return {
    isPlainAllowed: !(hasIndicator || hasLineBreak || hasSpecial || hasEdgeSpace || hasBreakSpace || hasSpaceBreak),
    isSingleAllowed: !(hasBreakSpace || hasSpaceBreak || hasSpecial),
    hasLineBreak
  };
}

function escapeCharacter(character: string): string {
  if (ESCAPES[character] !== undefined) return `\\${ESCAPES[character]}`;
  const code = getCode(character);
  const size = ESCAPE_BY_SIZE.find((entry) => code <= entry.limit) ?? ESCAPE_BY_SIZE[ESCAPE_BY_SIZE.length - 1];
  return `\\${size.letter}${code.toString(HEX_RADIX).toUpperCase().padStart(size.width, '0')}`;
}

function escapeForDoubleQuotes(text: string): string {
  const pieces = Array.from(text).map((character) => {
    const isEscaped = ALWAYS_ESCAPED.includes(character) || !isPrintableInDoubleQuotes(character);
    return isEscaped ? escapeCharacter(character) : character;
  });
  return `"${pieces.join('')}"`;
}

function formatScalar(text: string): string {
  if (text === '') return "''";
  const facts = getScalarFacts(text);
  if (facts.isPlainAllowed && isPlainText(text)) return text;
  if (facts.isSingleAllowed && !facts.hasLineBreak) return `'${text.replace(/'/g, "''")}'`;
  return escapeForDoubleQuotes(text);
}

if (typeof module !== 'undefined') module.exports = { formatScalar, isPlainText };
