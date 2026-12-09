// caps: none
// Once per device, when Loom Personal loads: brings the waiting YouTube likes and the let-go list that an earlier build
// kept in this device's own storage (Obsidian local storage, key loom-youtube-likes) into the plugin's list file, and
// removes the old saved YouTube sign-in value (loom-youtube-sign-in), which nothing uses any more. The old likes values
// are never deleted. The sign-in value is removed without being read.
// migrateOldLocalStorage({ app, files }) -> true when it ran now, false when it had run before or storage is missing
//   files = { readState, saveState } (the plugin's list file, already loaded)
// Tested in Node (test/youtube-local-migration.test.js).
const { mergeStates } = require('../../../bolts/src/youtube-pending/youtube-pending.ts');

const OLD_LIKES_KEY = 'loom-youtube-likes';
const OLD_SIGN_IN_KEY = 'loom-youtube-sign-in';
const DONE_KEY = 'loom-youtube-likes-merged';

function migrateOldLocalStorage({ app, files }) {
  if (typeof app.loadLocalStorage !== 'function' || typeof app.saveLocalStorage !== 'function') return false;
  try {
    if (app.loadLocalStorage(DONE_KEY)) return false;
    const old = app.loadLocalStorage(OLD_LIKES_KEY);
    if (old) files.saveState(mergeStates(files.readState(), old));
    app.saveLocalStorage(OLD_SIGN_IN_KEY, null);
    app.saveLocalStorage(DONE_KEY, true);
    return true;
  } catch (error) {
    // not marked done, so the next load tries again; the list file is never made worse by a failed attempt
    console.warn('Loom Personal: the old YouTube likes on this device could not be brought in', error);
    return false;
  }
}

if (typeof module !== 'undefined') module.exports = { migrateOldLocalStorage };
