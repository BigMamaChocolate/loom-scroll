// caps: notes-write
'use strict';
// Loom Personal's example note for the start card: "Start here/A note becomes a card.md". Made when it is missing
// (folder first), never overwritten when it is there.
//   ensureStartNote(vault, folder?) -> the note's path; folder is the Start here folder as named now; the vault only
//   needs adapter.exists, adapter.mkdir and create(path, text)
// Tested in Node: test/start-note.test.js.
const {
  START_NOTE_FOLDER,
  START_NOTE_NAME,
  START_NOTE_TEXT
} = require('../../../shuttle/src/home/start-card-model.ts');

/** @param {any} vault Obsidian's Vault (or a fake with the same three calls) @returns {Promise<string>} the path */
async function ensureStartNote(vault, folder = START_NOTE_FOLDER) {
  const path = `${folder}/${START_NOTE_NAME}`;
  if (await vault.adapter.exists(path)) return path;
  if (!(await vault.adapter.exists(folder))) await vault.adapter.mkdir(folder);
  await vault.create(path, START_NOTE_TEXT);
  return path;
}

module.exports = { ensureStartNote };
