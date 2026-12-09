// caps: none
// Bolts (thin wrapper over the vault adapter's file calls): the atomic notes index's file side.
// listNoteFiles(adapter, folder) -> every .md path under the folder, sub folders too; dot files left out; a missing
//   folder gives []
// readNoteList(adapter, dir) / writeNoteList(adapter, dir, list): the index's note list, one JSON file in the plugin
//   folder (`<dir>/notes.json`); a missing or damaged file reads as {} (it is only a cache)
// ensureFolder(adapter, dir): makes the folder when it is not there
// The adapter is Obsidian's vault adapter (exists, read, write, list, mkdir), phone included.
// Tested in Node (test/atomic-index/index-files.test.js).

/** The vault adapter calls this file uses. */
interface IndexAdapter {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  write(path: string, text: string): Promise<void>;
  list(path: string): Promise<{ files: string[]; folders: string[] }>;
  mkdir(path: string): Promise<void>;
}

const NOTE_LIST_FILE = 'notes.json';

/** @returns {string[]} the .md files under a folder (all depths); a folder that is not there gives [] */
async function listNoteFiles(adapter: IndexAdapter, folder: string): Promise<string[]> {
  let listing: { files: string[]; folders: string[] };
  try {
    listing = await adapter.list(folder);
  } catch (error) {
    return [];
  }
  const found = listing.files.filter((path) => {
    const name = path.split('/').pop() || '';
    return /\.md$/i.test(name) && !name.startsWith('.');
  });
  for (const sub of listing.folders) {
    const subName = sub.split('/').pop() || '';
    if (subName.startsWith('.')) continue;
    found.push(...(await listNoteFiles(adapter, sub)));
  }
  return found;
}

async function ensureFolder(adapter: IndexAdapter, dir: string): Promise<void> {
  try {
    if (!(await adapter.exists(dir))) await adapter.mkdir(dir);
  } catch (error) {
    // the write that follows says if the folder is really not there
  }
}

/** @returns {Record<string, unknown>} the saved note list; {} when none or unreadable */
async function readNoteList(adapter: IndexAdapter, dir: string): Promise<Record<string, any>> {
  const path = `${dir}/${NOTE_LIST_FILE}`;
  try {
    if (!(await adapter.exists(path))) return {};
    const parsed = JSON.parse(await adapter.read(path));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    return {};
  }
}

async function writeNoteList(adapter: IndexAdapter, dir: string, list: Record<string, unknown>): Promise<void> {
  await ensureFolder(adapter, dir);
  await adapter.write(`${dir}/${NOTE_LIST_FILE}`, JSON.stringify(list));
}

if (typeof module !== 'undefined') module.exports = { listNoteFiles, readNoteList, writeNoteList, ensureFolder };
