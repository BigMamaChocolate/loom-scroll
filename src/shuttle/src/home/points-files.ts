// caps: notes-read, notes-write
// Shuttle (mapping): the files behind Work Home's bullet capture: a new Scratch note written from the points, and
// taking that note back. The paths come from the Scratch bolt; this file only talks to the vault. Tested on a fake app
// in Node (test/home/points-files.test.js).
const { SCRATCH_FOLDER, getScratchStamp, getScratchNotePath } = require('../../../bolts/src/scratch/scratch.js');

const { makeFolder } = require('../../../bolts/src/vault-files/vault-files.ts');

type PointsFile = { path: string };
// The parts of Obsidian's app this file uses (Obsidian ships no types here, so they are spelled out).
type PointsApp = {
  vault: {
    getAbstractFileByPath: (path: string) => PointsFile | null;
    cachedRead: (file: PointsFile) => Promise<string>;
    createFolder: (path: string) => Promise<unknown>;
    create: (path: string, text: string) => Promise<PointsFile>;
  };
  fileManager: { trashFile: (file: PointsFile) => Promise<void> };
};

/** Makes the folder (and its parents) when missing. */
async function ensureFolder(app: PointsApp, folder: string): Promise<void> {
  await makeFolder(
    {
      exists: (path: string) => !!app.vault.getAbstractFileByPath(path),
      mkdir: (path: string) => app.vault.createFolder(path)
    },
    folder
  );
}

/** @param where.moment the time of the note (default now) @param where.folder the Scratch folder (the setting; default
 * Scratch) @returns the path of the new Scratch note holding the text */
async function saveScratchPoints(
  app: PointsApp,
  text: string,
  where: { moment?: Date; folder?: string } = {}
): Promise<string> {
  const { moment = new Date(), folder = SCRATCH_FOLDER } = where;
  const isTaken = (taken: string): boolean => !!app.vault.getAbstractFileByPath(taken);
  const path = getScratchNotePath(getScratchStamp(moment), isTaken, folder);
  await ensureFolder(app, folder);
  await app.vault.create(path, text);
  return path;
}

/** Undo: the note goes to the trash (the vault's own setting decides where). */
async function removeScratchPoints(app: PointsApp, path: string): Promise<void> {
  const file = app.vault.getAbstractFileByPath(path);
  if (file) await app.fileManager.trashFile(file);
}

if (typeof module !== 'undefined') {
  module.exports = { ensureFolder, saveScratchPoints, removeScratchPoints };
}
