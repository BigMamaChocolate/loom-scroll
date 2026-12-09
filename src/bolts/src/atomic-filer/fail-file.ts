// caps: none
// Bolts (thin wrapper over the vault adapter): what happens to an inbox file that went wrong. Ports _fail of
// dev/engine/zk.py: the file moves to `<its inbox>/_failed/` under its own name (a number is added when that name is
// taken) with a `<name>.error.txt` beside it that says why and how to try again; a file the AI could not be asked
// about goes back under its own name (`restoreFile`). A move that cannot be made leaves the file where it is.
// failFile(adapter, { path, original }, { error, now }) -> the new path, or null when it could not be moved
// restoreFile(adapter, path, originalPath) -> undefined: renames a claimed file back to its own name
// Tested in Node through the filer (test/atomic-filer/run-filer.test.js).

const getFolderOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const getNameOf = (path: string): string => path.split('/').pop() || path;
const PAD = 2;
const FIRST_COPY = 2;
const pad = (number: number): string => String(number).padStart(PAD, '0');

function getStampText(now: number): string {
  const moment = new Date(now);
  const date = `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
  return `${date} ${pad(moment.getHours())}:${pad(moment.getMinutes())}`;
}

/** @returns {Promise<string>} a path in the folder that is not taken: "name", "name (2).md" ... */
async function pickFreePath(adapter: any, folder: string, name: string): Promise<string> {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let path = `${folder}/${name}`;
  for (let number = FIRST_COPY; await adapter.exists(path); number++)
    path = `${folder}/${stem} (${number})${extension}`;
  return path;
}

async function failFile(adapter: any, file: { path: string; original: string }, failure: { error: any; now: number }) {
  const { path, original: originalPath } = file;
  const { error, now } = failure;
  try {
    const folder = `${getFolderOf(originalPath)}/_failed`;
    if (!(await adapter.exists(folder))) await adapter.mkdir(folder);
    const target = await pickFreePath(adapter, folder, getNameOf(originalPath));
    await adapter.rename(path, target);
    const message = (error && error.message) || String(error);
    const note = `${getStampText(now)}\n${message}\n\nMove the note back into the inbox to try again.\n`;
    await adapter.write(`${target}.error.txt`, note);
    return target;
  } catch (moveError) {
    return null;
  }
}

async function restoreFile(adapter: any, path: string, originalPath: string): Promise<void> {
  if (path === originalPath) return;
  try {
    await adapter.rename(path, originalPath);
  } catch (error) {
    // it stays claimed by this device and is picked up again by this device next time
  }
}

if (typeof module !== 'undefined') module.exports = { failFile, restoreFile };
