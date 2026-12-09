// caps: none
// Bolts (model) helper: one readable line of a note's markdown, for a card that shows a note by a line of its own.
// pickNoteLine(text, shown?) -> the first line that is not front matter, code, a heading, a table, a callout, a rule or
// html; list, checkbox and quote markers, link brackets and emphasis are stripped; 24 to 160 letters with a space and
// no web link. `shown` (a Set of lowercased single-spaced lines) skips a line already on screen. '' = no such line.
// getLineKey(text) -> the text on one line, single spaces, trimmed, lower case ('' for nothing): what `shown` holds.
// The one note-line picker: Forgotten and Home's picture quote (via shuttle/look/picture-quote.ts) use it.
const { getBodyAfterFrontMatter } = require('../note-text/note-text.ts');

const getLineKey = (text: unknown): string =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const MIN_LETTERS = 24;
const MAX_LETTERS = 160;
const SHORT_SHOWN = 12;

function getBodyOf(text: unknown): string {
  let body = String(text ?? '').replace(/^﻿/, '');
  body = getBodyAfterFrontMatter(body, 'pick');
  // (an Obsidian comment, %% ... %%, is hidden in reading view: Scratch's stamp is one, no part of a note's words)
  return body.replace(/%%[\s\S]*?%%/g, '');
}

function getPlainLine(line: string): string {
  return line
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '')
    .replace(/^\s*>\s?/, '')
    .replace(/!?\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/!?\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~=]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getIsReadable(raw: string): boolean {
  if (raw.length < MIN_LETTERS || raw.length > MAX_LETTERS || !/\s/.test(raw)) return false;
  return !/https?:\/\/|#\w+\s*$/.test(raw);
}

function pickNoteLine(text: unknown, shown?: Set<string>): string {
  const seen = shown || new Set<string>();
  const longShown = [...seen].filter((line) => line.length >= SHORT_SHOWN);
  let isFence = false;
  for (const line of getBodyOf(text).split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      isFence = !isFence;
      continue;
    }
    if (isFence || /^\s*(#|\||>\s*\[!|---|\*\*\*|<)/.test(line)) continue;
    const raw = getPlainLine(line);
    if (!getIsReadable(raw)) continue;
    const key = getLineKey(raw);
    if (seen.has(key) || longShown.some((each) => each.includes(key) || key.includes(each))) continue;
    return raw;
  }
  return '';
}

if (typeof module !== 'undefined') module.exports = { pickNoteLine, getLineKey };
