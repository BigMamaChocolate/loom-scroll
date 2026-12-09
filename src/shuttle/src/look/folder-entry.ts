// caps: none
// Shuttle: checks what was typed in a row of the Folder names page before it is saved. Pure: Obsidian's normalizePath
// is handed in (bolts and shuttle cannot import obsidian).
//   getCheckedFolder(text, normalize) -> { name } (the folder as a vault path; '' = back to its default) or { error }
//     (a plain sentence: a part starting with a dot, a character Windows cannot hold, or a path outside the vault)
//   getCheckedPage(text, normalize) -> { path } ('' = back to Scratch.md; .md is added when missing) or { error }
//   getClashingKey(names, key, name) -> the other row that already has this folder (any letter case), or ''
// Tested in Node: test/look/folder-entry.test.js.
const { getCleanFolder, FOLDER_DEFAULTS } = require('../../../bolts/src/folder-names/folder-names.ts');
const { getWhCleanScratchPagePath } = require('./look-settings.ts');

const ILLEGAL_CHARACTERS = /[:*?"<>|\u0000-\u001f]/;
const DOT_PART = /(^|\/)\./;
const NOTE_ENDING = /\.md$/i;
const ILLEGAL_WORDS = 'A folder name cannot contain : * ? " < > |';
const PAGE_ILLEGAL_WORDS = 'A page name cannot contain : * ? " < > |';
const DOT_WORDS = 'A folder name cannot start with a dot.';
const OUTSIDE_WORDS = 'A folder must be a path inside the vault.';
const PAGE_OUTSIDE_WORDS = 'A page must be a note inside the vault.';

type Normalize = (path: string) => string;

function getCheckedFolder(text: string, normalize: Normalize): { name: string } | { error: string } {
  const typed = String(text || '').trim();
  if (!typed) return { name: '' };
  if (ILLEGAL_CHARACTERS.test(typed)) return { error: ILLEGAL_WORDS };
  const name = getCleanFolder(normalize(typed));
  if (!name) return { error: OUTSIDE_WORDS };
  if (DOT_PART.test(name)) return { error: DOT_WORDS };
  return { name };
}

function getCheckedPage(text: string, normalize: Normalize): { path: string } | { error: string } {
  const typed = String(text || '').trim();
  if (!typed) return { path: '' };
  if (ILLEGAL_CHARACTERS.test(typed)) return { error: PAGE_ILLEGAL_WORDS };
  const normal = normalize(typed);
  const path = NOTE_ENDING.test(normal) ? normal : normal + '.md';
  if (DOT_PART.test(path)) return { error: DOT_WORDS };
  if (getWhCleanScratchPagePath(path) !== path) return { error: PAGE_OUTSIDE_WORDS };
  return { path };
}

function getClashingKey(names: Record<string, string>, key: string, name: string): string {
  const wanted = (name || (FOLDER_DEFAULTS as Record<string, string>)[key] || '').toLowerCase();
  return Object.keys(names).find((other) => other !== key && names[other].toLowerCase() === wanted) || '';
}

if (typeof module !== 'undefined') module.exports = { getCheckedFolder, getCheckedPage, getClashingKey };
