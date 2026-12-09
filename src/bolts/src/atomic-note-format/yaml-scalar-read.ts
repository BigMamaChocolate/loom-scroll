// caps: none
// Bolts (pure): reading one YAML value the way PyYAML's safe_load does (YAML 1.1). A quoted text keeps its text; a
// plain word is a bool (yes/no/on/off/true/false), null (~, null, empty), a number (12, 0x1F, 1_000, 1.5, .inf) or a
// date, else text. A broken value (unclosed quote, a bad escape, a date that does not exist) throws an Error.
// readQuoted(text) -> {value, rest} for a text starting with " or ' ; readPlain(text) -> the resolved value
// Tested in Node (test/atomic-note-format/yaml-scalar-read.test.js).
const { makeYamlDate, makeYamlDateTime } = require('./yaml-value.ts');

const BOOL_WORDS: Record<string, boolean> = {
  yes: true,
  Yes: true,
  YES: true,
  no: false,
  No: false,
  NO: false,
  true: true,
  True: true,
  TRUE: true,
  false: false,
  False: false,
  FALSE: false,
  on: true,
  On: true,
  ON: true,
  off: false,
  Off: false,
  OFF: false
};
const NULL_WORDS = new Set(['', '~', 'null', 'Null', 'NULL']);
const DECIMAL_INTEGER = /^[-+]?(?:0|[1-9][0-9_]*)$/;
const OCTAL_INTEGER = /^[-+]?0[0-7_]+$/;
const HEX_INTEGER = /^[-+]?0x[0-9a-fA-F_]+$/;
const BINARY_INTEGER = /^[-+]?0b[0-1_]+$/;
const SEXAGESIMAL_INTEGER = /^[-+]?[1-9][0-9_]*(?::[0-5]?[0-9])+$/;
const DECIMAL_FLOAT = /^(?:[-+]?(?:[0-9][0-9_]*)\.[0-9_]*(?:[eE][-+][0-9]+)?|\.[0-9][0-9_]*(?:[eE][-+][0-9]+)?)$/;
const SEXAGESIMAL_FLOAT = /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/;
const SPECIAL_FLOAT = /^([-+]?)\.(inf|Inf|INF)$|^\.(nan|NaN|NAN)$/;
const PLAIN_DATE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const PLAIN_DATE_TIME = new RegExp(
  '^[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}(?:[Tt]|[ \\t]+)[0-9]{1,2}:[0-9]{2}:[0-9]{2}' +
    '(?:\\.[0-9]*)?(?:[ \\t]*(?:Z|[-+][0-9]{1,2}(?::[0-9]{2})?))?$'
);
const SINGLE_CHARACTER_ESCAPES: Record<string, string> = {
  0: '\0',
  a: '\x07',
  b: '\b',
  t: '\t',
  '\t': '\t',
  n: '\n',
  v: '\x0b',
  f: '\f',
  r: '\r',
  e: '\x1b',
  ' ': ' ',
  '"': '"',
  '/': '/',
  '\\': '\\',
  N: '\x85',
  _: '\xa0',
  L: ' ',
  P: ' '
};
const HEX_ESCAPE_WIDTHS: Record<string, number> = { x: 2, u: 4, U: 8 };
const SEXAGESIMAL_BASE = 60;
const BASE_PREFIX_LENGTH = 2;
const ESCAPE_LENGTH = 2;
const HEX_BASE = 16;
const OCTAL_BASE = 8;
const BINARY_BASE = 2;
const DECIMAL_BASE = 10;

type QuotedRead = { value: string; rest: string };

/** Counts a number with underscores and a sign: "-1_000" -> -1000. */
function readSignedNumber(text: string, parse: (digits: string) => number): number {
  const sign = text.startsWith('-') ? -1 : 1;
  return sign * parse(text.replace(/^[-+]/, '').replace(/_/g, ''));
}

function readSexagesimal(text: string): number {
  const sumParts = (digits: string) =>
    digits.split(':').reduce((total, part) => total * SEXAGESIMAL_BASE + parseFloat(part), 0);
  return readSignedNumber(text, sumParts);
}

function readInteger(text: string): number | undefined {
  const dropPrefix = (digits: string) => digits.slice(BASE_PREFIX_LENGTH);
  if (DECIMAL_INTEGER.test(text)) return readSignedNumber(text, (digits) => parseInt(digits, DECIMAL_BASE));
  if (HEX_INTEGER.test(text)) return readSignedNumber(text, (digits) => parseInt(dropPrefix(digits), HEX_BASE));
  if (BINARY_INTEGER.test(text)) return readSignedNumber(text, (digits) => parseInt(dropPrefix(digits), BINARY_BASE));
  if (OCTAL_INTEGER.test(text)) return readSignedNumber(text, (digits) => parseInt(digits, OCTAL_BASE));
  if (SEXAGESIMAL_INTEGER.test(text)) return readSexagesimal(text);
  return undefined;
}

function readFloat(text: string): number | undefined {
  const special = SPECIAL_FLOAT.exec(text);
  if (special && special[3]) return NaN;
  if (special) return special[1] === '-' ? -Infinity : Infinity;
  if (DECIMAL_FLOAT.test(text)) return readSignedNumber(text, (digits) => parseFloat(digits));
  if (SEXAGESIMAL_FLOAT.test(text)) return readSexagesimal(text);
  return undefined;
}

function readDate(text: string): unknown {
  const date = PLAIN_DATE.exec(text);
  if (date) {
    const [, year, month, day] = date;
    const moment = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (moment.getUTCMonth() !== Number(month) - 1 || moment.getUTCDate() !== Number(day)) throw new Error('bad date');
    return makeYamlDate(text);
  }
  if (PLAIN_DATE_TIME.test(text)) return makeYamlDateTime(text.replace(/-(\d)(?=-|[Tt ])/g, '-0$1'));
  return undefined;
}

/** A word without quotes, resolved like PyYAML: bool, null, number, date, or the text itself. */
function readPlain(text: string): unknown {
  if (text in BOOL_WORDS) return BOOL_WORDS[text];
  if (NULL_WORDS.has(text)) return null;
  const number = readInteger(text) ?? readFloat(text);
  if (number !== undefined) return number;
  const date = readDate(text);
  return date === undefined ? text : date;
}

function readHexEscape(text: string, position: number): { character: string; next: number } {
  const width = HEX_ESCAPE_WIDTHS[text[position]];
  const digits = text.slice(position + 1, position + 1 + width);
  if (digits.length !== width || !/^[0-9a-fA-F]+$/.test(digits)) throw new Error('bad escape');
  return { character: String.fromCodePoint(parseInt(digits, HEX_BASE)), next: position + 1 + width };
}

/** A "double quoted" value starting at the quote: its escapes resolved, and what follows the closing quote. */
function readDoubleQuoted(text: string): QuotedRead {
  let value = '';
  let position = 1;
  while (position < text.length) {
    const character = text[position];
    const code = text[position + 1];
    if (character === '"') return { value, rest: text.slice(position + 1) };
    if (character !== '\\') {
      value += character;
      position++;
    } else if (code in HEX_ESCAPE_WIDTHS) {
      const hex = readHexEscape(text, position + 1);
      value += hex.character;
      position = hex.next;
    } else if (code !== undefined && code in SINGLE_CHARACTER_ESCAPES) {
      value += SINGLE_CHARACTER_ESCAPES[code];
      position += ESCAPE_LENGTH;
    } else {
      throw new Error('bad escape');
    }
  }
  throw new Error('unclosed quote');
}

function readSingleQuoted(text: string): QuotedRead {
  let value = '';
  let position = 1;
  while (position < text.length) {
    if (text[position] !== "'") {
      value += text[position];
      position++;
    } else if (text[position + 1] === "'") {
      value += "'";
      position += ESCAPE_LENGTH;
    } else {
      return { value, rest: text.slice(position + 1) };
    }
  }
  throw new Error('unclosed quote');
}

function readQuoted(text: string): QuotedRead {
  return text[0] === '"' ? readDoubleQuoted(text) : readSingleQuoted(text);
}

if (typeof module !== 'undefined') module.exports = { readQuoted, readPlain };
