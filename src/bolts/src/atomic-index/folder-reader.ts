// caps: none
// Bolts (thin wrapper over the vault adapter): read the notes folder into note records, re-reading only notes whose
// mtime or size changed (the engine's rule in Index.sync).
// readNotesFolder(adapter, folder, known) -> { records: Map<rel, record>, isChanged }
//   known: the records the index already holds; a note whose mtime and size match is reused without a read.
//   isChanged: true when any record is new or differs from the known one (the saved list needs writing).
// Tested through the index (test/atomic-index/atomic-index.test.js).
const { makeNoteRecord } = require('./note-record.ts');
const { listNoteFiles } = require('./index-files.ts');

const READ_AT_ONCE = 32;

/** @returns {Promise<object|null>} the note's record: the known one when untouched, a fresh one when changed */
async function readOneNote(adapter: any, path: string, old: any): Promise<any | null> {
  try {
    const stat = await adapter.stat(path);
    if (!stat) return null;
    if (old && old.mtime === stat.mtime && old.size === stat.size) return old;
    return makeNoteRecord(path, await adapter.read(path), stat);
  } catch (error) {
    return old || null; // unreadable right now: keep what we knew
  }
}

async function readNotesFolder(adapter: any, folder: string, known: Map<string, any>) {
  const paths: string[] = await listNoteFiles(adapter, folder);
  const records = new Map<string, any>();
  let isChanged = false;
  for (let start = 0; start < paths.length; start += READ_AT_ONCE) {
    const part = paths.slice(start, start + READ_AT_ONCE);
    const found = await Promise.all(part.map((path) => readOneNote(adapter, path, known.get(path))));
    for (const record of found) {
      if (!record) continue;
      if (known.get(record.rel) !== record) isChanged = true;
      records.set(record.rel, record);
    }
  }
  return { records, isChanged };
}

if (typeof module !== 'undefined') module.exports = { readNotesFolder };
