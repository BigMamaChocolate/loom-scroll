// caps: notes-write
// Where the waiting YouTube likes are kept: one small file a device in the plugin's own folder (inside the vault's
// config folder, so it works the same on a phone and a computer).
// The list is held in memory and every change is written
// through, so the rest of the YouTube code can read and save it without waiting.
// makePluginFiles({ adapter, filePath, seedPath?, normalizePath }) -> { load(), readState(), saveState(state) }
//   load() reads the file once (a missing or unreadable file is an empty list); call it before the first readState.
//   A device with no file of its own yet starts from seedPath's list (if there is one), once, and writes its own.
//   saveState(state) keeps it in memory at once and writes it after any write still running
// Tested in Node (test/youtube-plugin-files.test.js).
const { readState: readLikesState } = require('../../../bolts/src/youtube-pending/youtube-pending.ts');

function makePluginFiles(setup) {
  const { adapter, filePath, seedPath, normalizePath } = setup;
  const path = normalizePath(filePath);
  const seed = seedPath ? normalizePath(seedPath) : '';
  let state = readLikesState(null);
  let writing = Promise.resolve();

  async function readFrom(source) {
    try {
      state = readLikesState(JSON.parse(await adapter.read(source)));
    } catch (error) {
      // a damaged file starts an empty list: the playlist brings its likes back
      console.warn('Loom Personal: the waiting YouTube likes could not be read', error);
    }
  }

  async function load() {
    if (await adapter.exists(path)) return readFrom(path);
    if (seed && seed !== path && (await adapter.exists(seed))) {
      await readFrom(seed);
      saveState(state); // this device's own file from now on
    }
  }

  // (a function declaration: load() above calls it)
  function saveState(next) {
    state = next;
    const text = JSON.stringify(next);
    writing = writing
      .then(() => adapter.write(path, text))
      .catch((error) => console.warn('Loom Personal: could not save the waiting YouTube likes', error));
  }

  return { load, readState: () => state, saveState };
}

if (typeof module !== 'undefined') module.exports = { makePluginFiles };
