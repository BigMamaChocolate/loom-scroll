// caps: notes-write
// The two small file helpers the screenshot filing and the notes it makes share, through the vault adapter only (so
// they run on a phone and on the PC).
// makeFolder(adapter, folder) -> the folder and its parents exist
// getFreePath(adapter, { folder, stem, extension }) -> folder/stem.ext, else folder/stem 2.ext, 3 ... (the first free)
// getStampParts(stamp) -> { year, month, day, hour, minute } of a yyyyMMdd-HHmmss stamp
// getFolderOf(path) -> the folder part of a path
// getDonePath(file, taken, doneDir?) -> where a dealt-with intake is kept: done\shots\YYYYMM\<same name>
const { makeFolder, getFreePath: getFirstFreePath } = require('../vault-files/vault-files.ts');
const DONE_SHOTS_DIR = '_phone-inbox/done/shots';
const STAMP_PARTS = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/;

type FilesAdapter = any;

async function getFreePath(
  adapter: FilesAdapter,
  name: { folder: string; stem: string; extension: string }
): Promise<string> {
  const { folder, stem, extension } = name;
  return getFirstFreePath(
    adapter,
    `${folder}/${stem}.${extension}`,
    (attempt: number) => `${folder}/${stem} ${attempt}.${extension}`
  );
}

/** The stamp's parts as text: year, month, day, hour, minute. */
function getStampParts(stamp: string) {
  const [, year, month, day, hour, minute] = STAMP_PARTS.exec(stamp) || [];
  return { year, month, day, hour, minute };
}

const getFolderOf = (path: string): string => path.slice(0, path.lastIndexOf('/'));

/** Where an intake (or its picture) is kept once dealt with: done\shots\YYYYMM\<same name>. */
function getDonePath(file: string, taken: string, doneDir: string = DONE_SHOTS_DIR): string {
  const { year, month } = getStampParts(taken);
  return `${doneDir}/${year}${month}/${file.slice(file.lastIndexOf('/') + 1)}`;
}

if (typeof module !== 'undefined')
  module.exports = { DONE_SHOTS_DIR, makeFolder, getFreePath, getStampParts, getFolderOf, getDonePath };
