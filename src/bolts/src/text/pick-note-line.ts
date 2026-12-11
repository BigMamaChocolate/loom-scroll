// caps: none
// Bolts (model) helper: one readable line of a note's markdown, for a card that shows a note by a line of its own.
// pickNoteLine(text, shown?) -> the first line that is not front matter, code, a heading, a table, a callout, a rule or
// html; list, checkbox and quote markers, link brackets and emphasis are stripped; 24 to 160 letters with a space and
// no web link. `shown` (a Set of lowercased single-spaced lines) skips a line already on screen. '' = no such line.
// getLineKey(text) -> the text on one line, single spaces, trimmed, lower case ('' for nothing): what `shown` holds.
// pickCardLine(text, title) -> the body under a note card's headline: never the headline; a long line is clipped and a
// short one taken when no better line is there; '' when the note has no other words.
// The note-line picker: Forgotten and Home's picture quote (via shuttle/look/picture-quote.ts) use it.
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

/** The prose lines of a note in order (no front matter, code, heading, table, callout, rule or html), as written. */
function getProseLines(text: unknown): string[] {
  const lines: string[] = [];
  let isFence = false;
  for (const line of getBodyOf(text).split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      isFence = !isFence;
      continue;
    }
    if (isFence || /^\s*(#|\||>\s*\[!|---|\*\*\*|<)/.test(line)) continue;
    lines.push(line);
  }
  return lines;
}

function pickNoteLine(text: unknown, shown?: Set<string>): string {
  const seen = shown || new Set<string>();
  const longShown = [...seen].filter((line) => line.length >= SHORT_SHOWN);
  for (const line of getProseLines(text)) {
    const raw = getPlainLine(line);
    if (!getIsReadable(raw)) continue;
    const key = getLineKey(raw);
    if (seen.has(key) || longShown.some((each) => each.includes(key) || key.includes(each))) continue;
    return raw;
  }
  return '';
}

/** A line with its picture embeds taken out: a line of only a picture has no words. */
const getWithoutEmbeds = (line: string): string => line.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, ' ');

/** A long line cut on a whole word to the most letters a card line holds, with an ellipsis. */
function getClipped(raw: string): string {
  const cut = raw.slice(0, MAX_LETTERS - 1);
  const word = cut.lastIndexOf(' ');
  return (word > MIN_LETTERS ? cut.slice(0, word) : cut).trimEnd() + '…';
}

/**
 * The words under a note card's headline, never the headline itself. The first readable line (24 to 160 letters); else
 * the first long line, clipped on a whole word; else the first short line (a note of only "Feed it twice a day.").
 * '' when the note has no other words.
 */
function pickCardLine(text: unknown, title: unknown): string {
  const titleKey = getLineKey(
    getPlainLine(String(title ?? '').replace(/^\d{4}-\d{2}-\d{2}\s+/, '')).replace(/[.:]+$/, '')
  );
  const plain = getProseLines(text)
    .map((line) => getPlainLine(getWithoutEmbeds(line)))
    .filter((raw) => raw && !/https?:\/\/|#\w+\s*$/.test(raw) && getLineKey(raw.replace(/[.:]+$/, '')) !== titleKey);
  const readable = plain.find((raw) => getIsReadable(raw));
  if (readable) return readable;
  const long = plain.find((raw) => raw.length > MAX_LETTERS && /\s/.test(raw));
  if (long) return getClipped(long);
  return plain.find((raw) => /\p{L}/u.test(raw)) || '';
}

if (typeof module !== 'undefined') module.exports = { pickNoteLine, pickCardLine, getLineKey };
