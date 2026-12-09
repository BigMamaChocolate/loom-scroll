// caps: none
// Bolts (thin wrapper over the vault adapter): Add a quick note. Writes what was typed as its own timestamped .md in
// the inbox ("Quick note 2026-11-17 1432.md"), where the filer picks it up like any other note. Port of
// save_quick_note of dev/engine/zk.py, on any device (a phone too); the inbox is in the vault, so it needs no path.
// saveQuickNote({ adapter, inboxFolder, text, now }) -> { path, name }
//   throws "Nothing to save." for empty text; a name already taken in the same minute gets " (2)", " (3)"
// Tested in Node (test/atomic-maintenance/add-quick-note.test.js).
const { getUniqueName } = require('../atomic-note-format/names.ts');
const { getFileStamp } = require('../atomic-filer/read-inbox-file.ts');
const { ensureFolder } = require('../atomic-index/index-files.ts');

const MD_EXTENSION = /\.md$/i;

/** @returns {Promise<Set<string>>} the lower-case names (no .md) already in the folder */
async function readTakenNames(adapter: any, folder: string): Promise<Set<string>> {
  try {
    const listing = await adapter.list(folder);
    const names = listing.files.map((path: string) => (path.split('/').pop() || '').replace(MD_EXTENSION, ''));
    return new Set(names.map((name: string) => name.toLowerCase()));
  } catch (error) {
    return new Set();
  }
}

async function saveQuickNote(options: { adapter: any; inboxFolder: string; text: string; now: number }) {
  const { adapter, inboxFolder } = options;
  const text = String(options.text || '').trim();
  if (!text) throw new Error('Nothing to save.');
  const stamp = getFileStamp(options.now);
  const wanted = `Quick note ${stamp.date} ${stamp.time}`;
  const name = getUniqueName(wanted, await readTakenNames(adapter, inboxFolder));
  const path = `${inboxFolder.replace(/\/+$/, '')}/${name}.md`;
  await ensureFolder(adapter, inboxFolder);
  await adapter.write(path, `${text}\n`);
  return { path, name };
}

if (typeof module !== 'undefined') module.exports = { saveQuickNote };
