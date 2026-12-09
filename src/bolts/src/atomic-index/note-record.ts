// caps: none
// Bolts (pure): what the atomic notes index keeps of one note: its name, aliases, the text that gets embedded and
// searched by words, and a fingerprint of the file text.
// makeNoteRecord(rel, fileText, { mtime, size }) -> { rel, title, aliases, text, hash, mtime, size }
//   title = the file name without .md (as the Python engine: p.stem); text = getNoteText(title, aliases, the meaning
//   part of the body), at most 6000 characters.
// Tested in Node (test/atomic-index/note-record.test.js).
const { splitFrontMatter, getNoteAliases } = require('../atomic-note-format/front-matter.ts');
const { getNoteText } = require('../atomic-note-format/note-text.ts');
const { loomHash } = require('../hash/hash.ts');

/** One note as the index keeps it. */
interface NoteRecord {
  rel: string;
  title: string;
  aliases: string[];
  text: string;
  hash: string;
  mtime: number;
  size: number;
}

const MD_EXTENSION = /\.md$/i;

/** @returns {string} the file name of a vault path without its folders and .md */
function getTitleOf(rel: string): string {
  const name = rel.split('/').pop() || rel;
  return name.replace(MD_EXTENSION, '');
}

/** @returns {NoteRecord} a note's record from its path, its file text and its file stat */
function makeNoteRecord(rel: string, fileText: string, stat: { mtime: number; size: number }): NoteRecord {
  const { meta, body } = splitFrontMatter(fileText);
  const title = getTitleOf(rel);
  const aliases: string[] = getNoteAliases(meta);
  return {
    rel,
    title,
    aliases,
    text: getNoteText(title, aliases, body),
    hash: loomHash(fileText) + ':' + fileText.length,
    mtime: stat.mtime,
    size: stat.size
  };
}

if (typeof module !== 'undefined') module.exports = { makeNoteRecord };
