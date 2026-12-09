// caps: notes-read, notes-write
// Shuttle (mapping): the note an empty Home card's button makes: a new note in its folder (Events, People, Tasks or
// Projects) with its properties, opened and ready to type, like a new Scratch note. The path and text come from the
// pure empty-hint bolt; this file only talks to the vault. Tested on a fake app in Node
// (test/home/hint-note-files.test.js).
const { getHintNoteAt } = require('../../../bolts/src/empty-hint/empty-hint.js');
const { ensureFolder } = require('./points-files.ts');

type HintFile = { path: string };
// The parts of Obsidian's app this file uses (Obsidian ships no types here, so they are spelled out).
type HintApp = {
  vault: {
    getAbstractFileByPath: (path: string) => HintFile | null;
    createFolder: (path: string) => Promise<unknown>;
    create: (path: string, text: string) => Promise<HintFile>;
  };
  workspace: { getLeaf: (isNewTab: boolean) => { openFile: (file: HintFile) => Promise<void> } };
};
/** A new note of this kind (event, person, task or project), opened. where.moment = the time (default now);
 * where.folders = the folder-names table's names (the folder the note goes to; today's names without).
 * @returns the file, or null for an unknown kind */
async function createHintNote(
  app: HintApp,
  kind: string,
  where: { moment?: Date; folders?: unknown } = {}
): Promise<HintFile | null> {
  const { moment = new Date(), folders } = where;
  const isTaken = (taken: string): boolean => !!app.vault.getAbstractFileByPath(taken);
  const note = getHintNoteAt(kind, moment, { isTaken, folders });

  if (!note) return null;
  await ensureFolder(app, note.path.slice(0, note.path.lastIndexOf('/')));
  const file = await app.vault.create(note.path, note.text);
  await app.workspace.getLeaf(false).openFile(file);
  return file;
}

if (typeof module !== 'undefined') module.exports = { createHintNote };
