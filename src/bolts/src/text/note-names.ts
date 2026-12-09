// caps: none
// Bolts (model) helper: a note's name as a card says it, never as a file name (design law: a caption is the note's
// title or nothing). getShortDate('2026-11-05', now) -> "5 Nov" (the year only when it is not now's year); '' when it
// is no date. getTitleWithDate('2026-11-05 Allotment visit', now) -> "Allotment visit, 5 Nov"; a name with no date at
// the front is returned as it is.
// getFromLine(basename, now) -> "From Allotment visit, 5 Nov" (the folder is never said).
// getIsStampName(basename) -> true for a name that is only a timestamp ("20260101-091000-phone").
// getNoteFirstLine(text) -> the first line of words in a note ('' when there are none).
// getTitleOfNote(basename, firstLine) -> the first line (cut at a word) for a timestamp-only name, else the name.
const { getBodyAfterFrontMatter } = require('../note-text/note-text.ts');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TITLE_CHARS = 60;
const LAST_MONTH = 12;
const LAST_DAY = 31;
const ISO_AT_START = /^(\d{4})-(\d{2})-(\d{2})(?:[\s_-]+(.*))?$/;
const STAMP_NAME =
  /^(\d{8}|\d{4}-\d{2}-\d{2})[\sT_-]?\d{4,6}(?:[-_][A-Za-z]+)?$|^\d{4}-\d{2}-\d{2}[\sT_-]\d{2}[-.:]\d{2}(?:[-.:]\d{2})?$/;

function getShortDate(iso: string, now: number): string {
  const found = ISO_AT_START.exec(String(iso || '').trim());
  if (!found || found[4]) return '';
  const month = Number(found[2]);
  const day = Number(found[3]);
  if (month < 1 || month > LAST_MONTH || day < 1 || day > LAST_DAY) return '';
  const year = Number(found[1]) === new Date(now).getFullYear() ? '' : ' ' + found[1];
  return `${day} ${MONTHS[month - 1]}${year}`;
}

function getTitleWithDate(basename: string, now: number): string {
  const name = String(basename || '').trim();
  const found = ISO_AT_START.exec(name);
  if (!found) return name;
  const date = getShortDate(`${found[1]}-${found[2]}-${found[3]}`, now);
  if (!date) return name;
  const title = (found[4] || '').trim();
  return title ? `${title}, ${date}` : date;
}

function getFromLine(basename: string, now: number): string {
  return 'From ' + getTitleWithDate(basename, now);
}

function getIsStampName(basename: string): boolean {
  return STAMP_NAME.test(String(basename || '').trim());
}

function getNoteFirstLine(text: unknown): string {
  let body = String(text ?? '').replace(/^﻿/, '');
  body = getBodyAfterFrontMatter(body, 'pick');
  let isFence = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      isFence = !isFence;
      continue;
    }
    if (isFence || /^\s*(---|\*\*\*|<)/.test(line)) continue;
    const plain = line
      .replace(/^\s*#+\s+/, '')
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '')
      .replace(/^\s*>\s?/, '')
      .replace(/!?\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
      .replace(/!?\[\[([^\]]+)\]\]/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`~=]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (plain) return plain;
  }
  return '';
}

function getTitleOfNote(basename: string, firstLine: string): string {
  const line = String(firstLine || '').trim();
  if (!line || !getIsStampName(basename)) return basename;
  if (line.length <= TITLE_CHARS) return line;
  return line.slice(0, TITLE_CHARS).replace(/\s+\S*$/, '') + '…';
}

type PairSide = { title: string; line?: string; path: string };

// The folder a note sits in as a word to tell it apart: the top folder, or the inner one when both share the top.
const getFolderWord = (path: string, isInner: boolean): string => {
  const parts = String(path || '').split('/');
  parts.pop();
  return (isInner ? parts[parts.length - 1] : parts[0]) || '';
};

// getPairTitles(first, second) -> [first, second] as the two notes are named in "One note or two?": a timestamp-only
// name gives way to the first line; when both would read the same, each adds its folder in brackets.
function getPairTitles(first: PairSide, second: PairSide): [string, string] {
  const names: [string, string] = [
    getTitleOfNote(first.title, first.line || ''),
    getTitleOfNote(second.title, second.line || '')
  ];
  if (names[0].toLowerCase() !== names[1].toLowerCase()) return names;
  const isInner = getFolderWord(first.path, false) === getFolderWord(second.path, false);
  const [one, other] = [getFolderWord(first.path, isInner), getFolderWord(second.path, isInner)];
  if (!one || !other || one === other) return names;
  return [`${names[0]} (${one})`, `${names[1]} (${other})`];
}

if (typeof module !== 'undefined')
  module.exports = {
    getShortDate,
    getTitleWithDate,
    getFromLine,
    getIsStampName,
    getNoteFirstLine,
    getTitleOfNote,
    getPairTitles
  };
