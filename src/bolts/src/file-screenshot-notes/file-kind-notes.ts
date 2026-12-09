// caps: notes-read, notes-write
// File it and the kinds, through the vault adapter only (so it runs on a phone and on the PC): when a screenshot is
// filed with the kind event, person, project or to-do, make-notes-from-kind says which notes it becomes and this file
// writes them, beside the screenshot, which stays where it is as their source.
// makeKindNotes(adapter, { shot, notePath, folders? }) -> null (nothing to make), or { record, links }: record =
//   { created: paths, edited: [{ path, before, after, line }] } is what undo needs; links = the "[[...]]" of every note
//   made or updated, empty when something failed part way (the screenshot is then not marked as made, so Keep can
//   still make them). It never throws: a note that cannot be written never blocks the filing.
//   shot = { kind, body, taken, name?, pick? }: name is the title or name the user typed in the review window; pick is
//   the path of the person they chose when two matched. notePath = the filed screenshot's path.
// undoKindNotes({ adapter, trash }, record) -> the notes made are trashed with trash(path); a person note that was
//   updated is put back as it was, or, if it was edited since, loses only the Mentions line.
// readPeopleNotes(adapter, folders?) -> every note below the People folder as a people entry (path, basename, aliases,
//   text); folders = the folder-names table's names (partial: a missing one is today's name)
// findPeople(adapter, name, folders?) -> [{ path, name }]: the People notes this name matches (the review window
//   offers them)
const {
  KIND_NOTE_KINDS,
  getKindNotes,
  getPeopleMatching,
  getPersonNote,
  getMentionRemoved
} = require('../make-notes-from-kind/make-notes-from-kind.ts');
const { makeFolder, getFreePath } = require('./adapter-files.ts');
const { getFolderNames } = require('../folder-names/folder-names.ts');
const { getCleanTags, getTopicsOf, getTagShapeAdded } = require('../tag-shape/tag-shape.ts');

type KindAdapter = any;
interface Edited {
  path: string;
  before: string;
  after: string;
  line: string;
}
interface KindRecord {
  created: string[];
  edited: Edited[];
}

const NOTE_EXTENSION = /\.md$/i;

const getLinkOf = (path: string): string => `[[${path.replace(NOTE_EXTENSION, '')}]]`;

/** Every .md file below a folder, folders inside it too (a folder that is not there has none). */
async function listNoteFiles(adapter: KindAdapter, folder: string): Promise<string[]> {
  if (!(await adapter.exists(folder))) return [];
  const listing = await adapter.list(folder);
  const files: string[] = (listing.files || []).filter((file: string) => NOTE_EXTENSION.test(file));
  for (const inner of listing.folders || []) files.push(...(await listNoteFiles(adapter, inner)));
  return files;
}

async function readPeopleNotes(adapter: KindAdapter, folders?: unknown) {
  const people = [];
  for (const path of await listNoteFiles(adapter, getFolderNames(folders).people))
    people.push(getPersonNote(path, String(await adapter.read(path))));
  return people;
}

async function findPeople(
  adapter: KindAdapter,
  name: string,
  folders?: unknown
): Promise<{ path: string; name: string }[]> {
  if (!String(name || '').trim()) return [];
  return getPeopleMatching(name, await readPeopleNotes(adapter, folders));
}

async function writeNewNote(adapter: KindAdapter, note: { folder: string; stem: string; text: string }) {
  await makeFolder(adapter, note.folder);
  const path = await getFreePath(adapter, { folder: note.folder, stem: note.stem, extension: 'md' });
  await adapter.write(path, note.text);
  return path;
}

async function makeKindNotes(adapter: KindAdapter, job: { shot: any; notePath: string; folders?: unknown }) {
  const { shot, notePath, folders } = job;
  if (!KIND_NOTE_KINDS.includes(shot.kind)) return null;
  const record: KindRecord = { created: [], edited: [] };
  try {
    const people = shot.kind === 'person' ? await readPeopleNotes(adapter, folders) : [];
    const { kind, body, taken, name, pick } = shot;
    const plan = getKindNotes({ kind, body, taken, name, pick, people, source: notePath, folders });
    // the one tag shape on each made note: the shot's kind, its topics and who chose them (see tag-shape)
    const shape = { kind, topics: getTopicsOf(getCleanTags(shot.tags)), tagsBy: shot.tagsBy };
    for (const note of plan.creates)
      record.created.push(await writeNewNote(adapter, { ...note, text: getTagShapeAdded(note.text, shape) }));
    for (const edit of plan.edits) {
      await adapter.write(edit.path, edit.after);
      record.edited.push(edit);
    }
    const links = [...record.created, ...plan.updated].map(getLinkOf);
    return links.length ? { record, links } : null;
  } catch (error) {
    console.warn('Loom: could not make the notes for a filed screenshot', error);
    return record.created.length || record.edited.length ? { record, links: [] as string[] } : null;
  }
}

async function putPersonBack(adapter: KindAdapter, edit: Edited): Promise<void> {
  if (!(await adapter.exists(edit.path))) return;
  const current = String(await adapter.read(edit.path));
  const restored = current === edit.after ? edit.before : getMentionRemoved(current, edit.line);
  if (restored !== current) await adapter.write(edit.path, restored);
}

async function undoKindNotes(
  vault: { adapter: KindAdapter; trash: (path: string) => Promise<unknown> },
  record: KindRecord
): Promise<void> {
  for (const path of record.created) if (await vault.adapter.exists(path)) await vault.trash(path);
  for (const edit of record.edited) await putPersonBack(vault.adapter, edit);
}

if (typeof module !== 'undefined') module.exports = { makeKindNotes, undoKindNotes, readPeopleNotes, findPeople };
