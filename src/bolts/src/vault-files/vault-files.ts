// caps: notes-write
// The two small file helpers every live copy of "make the folder" and "pick a name nothing uses" shares, through
// anything that can say whether a path exists and make a folder (the vault adapter on a phone and on the PC, or a
// small wrapper over Obsidian's vault).
// makeFolder(place, folder) -> the folder and its parents exist (each level is looked at, then made when missing)
// getFreePath(place, firstPath, getCopyPath) -> firstPath, else getCopyPath(2), getCopyPath(3) ... (the first free)
//   Each caller keeps its own suffix style: getCopyPath builds "stem-2.md", "stem 2.md" or "stem <id> 2.md".
// FIRST_COPY: the number the first copy gets.
const FIRST_COPY = 2;

type FilePlace = { exists: (path: string) => Promise<boolean> | boolean; mkdir: (path: string) => Promise<unknown> };

async function makeFolder(place: FilePlace, folder: string): Promise<void> {
  let built = '';
  for (const part of folder.split('/')) {
    built = built ? `${built}/${part}` : part;
    if (!(await place.exists(built))) await place.mkdir(built);
  }
}

async function getFreePath(
  place: FilePlace,
  firstPath: string,
  getCopyPath: (attempt: number) => string
): Promise<string> {
  let free = firstPath;
  for (let attempt = FIRST_COPY; await place.exists(free); attempt++) free = getCopyPath(attempt);
  return free;
}

if (typeof module !== 'undefined') module.exports = { FIRST_COPY, makeFolder, getFreePath };
