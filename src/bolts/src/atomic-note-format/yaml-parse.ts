// caps: none
// Bolts (pure): reads the front matter of a note, the part of YAML that notes use: "key: value" lines, block lists
// ("- x", flush or indented), flow lists and maps ([a, b], {a: 1}), quotes, comments, dates, nested mappings. Anything
// else (| and > blocks, anchors, tags, a value that runs over several lines) is "not ok": the caller then leaves the
// front matter exactly as it is, the same way zk.py does for YAML PyYAML cannot read.
// parseYamlMapping(text) -> {isOk, meta}; meta is {} when not ok or empty
// Tested in Node (test/atomic-note-format/yaml-parse.test.js).
const { readQuoted, readPlain } = require('./yaml-scalar-read.ts');
const { splitFlowItems } = require('./yaml-flow.ts');

type Line = { indent: number; text: string };
type YamlBlock = Record<string, unknown> | unknown[];

const UNSUPPORTED_START = /^[|>&*!%@`]/;
const BLANKS_AT_START = /^[ \t]+/;
const BLANKS_AT_END = /[ \t]+$/;
const COLON_BETWEEN_BLANKS = /(^|\s):(\s|$)/;

/** The lines being read and where the reader is; the readers below only move it through these methods. */
class LineCursor {
  lines: Line[];
  position = 0;

  constructor(lines: Line[]) {
    this.lines = lines;
  }

  getCurrent(): Line | undefined {
    return this.lines[this.position];
  }

  stepForward(): void {
    this.position++;
  }

  replaceCurrent(line: Line): void {
    this.lines[this.position] = line;
  }

  isDone(): boolean {
    return this.position >= this.lines.length;
  }
}

/** YAML only counts spaces and tabs as blanks around a value (a no-break space belongs to the text). */
function trimBlanks(text: string): string {
  return text.replace(BLANKS_AT_START, '').replace(BLANKS_AT_END, '');
}

/** The text before a " #" comment (a # inside quotes does not start one). */
function stripComment(text: string): string {
  let quote = '';
  for (let position = 0; position < text.length; position++) {
    const character = text[position];
    const previous = text[position - 1];
    if (quote) {
      quote = character === quote ? '' : quote;
    } else if (character === '"' || character === "'") {
      quote = position === 0 || /[\s[{,:]/.test(previous) ? character : '';
    } else if (character === '#' && (position === 0 || /\s/.test(previous))) {
      return text.slice(0, position).replace(BLANKS_AT_END, '');
    }
  }
  return text.replace(BLANKS_AT_END, '');
}

function readLines(text: string): Line[] {
  const lines: Line[] = [];
  for (const raw of text.split('\n')) {
    const content = raw.replace(BLANKS_AT_START, '');
    if (content === '' || content.startsWith('#')) continue;
    if (/^ *\t/.test(raw)) throw new Error('tab indent');
    lines.push({ indent: raw.length - content.length, text: stripComment(content) });
  }
  return lines;
}

/** Where the ":" that ends a key is (outside quotes, followed by a blank or the end), or -1. */
function findKeyEnd(text: string): number {
  let quote = '';
  for (let position = 0; position < text.length; position++) {
    const character = text[position];
    if (quote) {
      quote = character === quote ? '' : quote;
    } else if ((character === '"' || character === "'") && position === 0) {
      quote = character;
    } else if (character === ':' && (position === text.length - 1 || /\s/.test(text[position + 1]))) {
      return position;
    }
  }
  return -1;
}

function readKey(text: string): string {
  const key = trimBlanks(text);
  if (key.startsWith('"') || key.startsWith("'")) return readQuoted(key).value;
  return key;
}

function readFlow(text: string): unknown {
  const closer = text[0] === '[' ? ']' : '}';
  if (!text.endsWith(closer)) throw new Error('unclosed flow');
  const items: string[] = splitFlowItems(text.slice(1, -1));
  if (text[0] === '[') return items.map((item) => readInlineValue(item));
  const mapping: Record<string, unknown> = {};
  for (const item of items) {
    const keyEnd = findKeyEnd(item);
    if (keyEnd < 0) throw new Error('bad flow map');
    mapping[readKey(item.slice(0, keyEnd))] = readInlineValue(item.slice(keyEnd + 1));
  }
  return mapping;
}

/** One value written on a line: a quoted text, a [flow list], a {flow map} or a plain word. */
function readInlineValue(text: string): unknown {
  const value = trimBlanks(text);
  if (UNSUPPORTED_START.test(value)) throw new Error('unsupported');
  if (value.startsWith('"') || value.startsWith("'")) {
    const quoted = readQuoted(value);
    if (trimBlanks(quoted.rest) !== '') throw new Error('text after quote');
    return quoted.value;
  }
  if (value.startsWith('[') || value.startsWith('{')) return readFlow(value);
  if (COLON_BETWEEN_BLANKS.test(value)) throw new Error('mapping value not allowed here');
  return readPlain(value);
}

function isSequenceLine(text: string): boolean {
  return text === '-' || text.startsWith('- ');
}

/** A block under a key: deeper lines, or a list written flush with the key, or nothing (null). */
function readChildBlock(cursor: LineCursor, parentIndent: number, isFlushAllowed: boolean): unknown {
  const next = cursor.getCurrent();
  if (!next) return null;
  if (next.indent > parentIndent) return readBlock(cursor, next.indent);
  if (isFlushAllowed && next.indent === parentIndent && isSequenceLine(next.text))
    return readBlock(cursor, parentIndent);
  return null;
}

function readMapping(cursor: LineCursor, indent: number): Record<string, unknown> {
  const mapping: Record<string, unknown> = {};
  while (!cursor.isDone()) {
    const line = cursor.getCurrent() as Line;
    if (line.indent < indent) break;
    if (line.indent > indent || isSequenceLine(line.text)) throw new Error('unexpected line');
    const keyEnd = findKeyEnd(line.text);
    if (keyEnd < 0) throw new Error('no key');
    const rest = trimBlanks(line.text.slice(keyEnd + 1));
    cursor.stepForward();
    mapping[readKey(line.text.slice(0, keyEnd))] =
      rest === '' ? readChildBlock(cursor, indent, true) : readInlineValue(rest);
    const following = cursor.getCurrent();
    if (rest !== '' && following && following.indent > indent) throw new Error('multi-line value');
  }
  return mapping;
}

function readSequence(cursor: LineCursor, indent: number): unknown[] {
  const items: unknown[] = [];
  while (!cursor.isDone()) {
    const line = cursor.getCurrent() as Line;
    if (line.indent !== indent || !isSequenceLine(line.text)) break;
    const content = line.text.slice(1).replace(BLANKS_AT_START, '');
    const contentIndent = indent + (line.text.length - content.length);
    if (content === '') {
      cursor.stepForward();
      items.push(readChildBlock(cursor, indent, false));
    } else if (isSequenceLine(content) || findKeyEnd(content) >= 0) {
      cursor.replaceCurrent({ indent: contentIndent, text: content });
      items.push(readBlock(cursor, contentIndent));
    } else {
      cursor.stepForward();
      items.push(readInlineValue(content));
    }
  }
  return items;
}

function readBlock(cursor: LineCursor, indent: number): YamlBlock {
  const first = cursor.getCurrent() as Line;
  return isSequenceLine(first.text) ? readSequence(cursor, indent) : readMapping(cursor, indent);
}

function parseYamlMapping(text: string): { isOk: boolean; meta: Record<string, unknown> } {
  try {
    const cursor = new LineCursor(readLines(text));
    if (cursor.isDone()) return { isOk: true, meta: {} };
    const block = readBlock(cursor, (cursor.getCurrent() as Line).indent);
    if (Array.isArray(block) || !cursor.isDone()) return { isOk: false, meta: {} };
    return { isOk: true, meta: block };
  } catch (error) {
    return { isOk: false, meta: {} };
  }
}

if (typeof module !== 'undefined') module.exports = { parseYamlMapping };
