// caps: none
// Bolts (thin wrapper over the vault adapter): the note names already in use, so a new note or Source note never
// takes one ("Title (2)"). Port of the engine's `vault_names`: every .md under the notes and sources folders, lower
// case, no folder, no extension. Also the path of any one note, for the link a note gets when nothing is near it.
// readTakenNames(adapter, folders) -> Set<lower case name>
// pickAnyNote(adapter, folder, skip?) -> a note path (the first by name), or null when there is none
// Tested in Node (test/atomic-filer/take-names.test.js).
const { listNoteFiles } = require('../atomic-index/index-files.ts');

const MD_EXTENSION = /\.md$/i;

async function readTakenNames(adapter: any, folders: string[]): Promise<Set<string>> {
  const names = new Set<string>();
  for (const folder of folders) {
    for (const path of await listNoteFiles(adapter, folder)) {
      names.add((path.split('/').pop() || path).replace(MD_EXTENSION, '').toLowerCase());
    }
  }
  return names;
}

async function pickAnyNote(adapter: any, folder: string, skip: string[] = []): Promise<string | null> {
  const paths: string[] = (await listNoteFiles(adapter, folder)).filter((path: string) => !skip.includes(path));
  return paths.sort()[0] || null;
}

if (typeof module !== 'undefined') module.exports = { readTakenNames, pickAnyNote };
