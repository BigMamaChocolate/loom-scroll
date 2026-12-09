// caps: network
// Sets YouTube up in the plugin, on the PC and on the phone: this is where the real pieces are built (the file that
// keeps the waiting list inside the plugin's own folder, one file a device so a sync service never mixes two devices'
// lists, requestUrl, the file chooser). No Node and no sign-in.
// setUpYouTubeLikes(plugin, { Notice, Modal, Platform, askModel?, requestUrl?, normalizePath? })
//   -> the controller, or null without Platform. Called from registerPersonalCommands with its deps, which sets
//   plugin.youtube (youtube-likes-commands has the controller).
// Tested in Node (test/youtube-likes-setup.test.js).
const { registerYouTubeLikes } = require('./youtube-likes-commands.js');
const { makePluginFiles } = require('./youtube-plugin-files.js');
const { migrateOldLocalStorage } = require('./youtube-local-migration.js');
const { getDeviceId } = require('./picture-cache-methods.js');

const PLUGIN_ID = 'loom-personal';
const SEED_FILE_NAME = 'youtube-likes.json'; // the list a device without its own file starts from
const getFileName = (deviceId) => (deviceId ? `youtube-likes-${deviceId}.json` : SEED_FILE_NAME);

/**
 * Opens the system file chooser; resolves with the file's text, or null when nothing was chosen. The input sits in the
 * page (hidden) while the dialog is open: a detached one can be collected first, and then the pick never arrives.
 * It is made in `doc`, the window that was clicked (Settings is its own window in Obsidian 1.15, and a chooser only
 * opens in the window holding the click); without one, the focused window (Obsidian's activeDocument).
 */
function pickTextFile(doc) {
  const page = doc || globalThis.activeDocument || document;
  return new Promise((resolve, reject) => {
    const input = page.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv,.txt';
    input.style.display = 'none';
    const finish = (text) => {
      input.remove();
      resolve(text);
    };
    // a file that cannot be read ends the pick in an error (the caller shows it), with the input taken out of the page
    input.addEventListener('change', async () => {
      try {
        finish(input.files[0] ? await input.files[0].text() : null);
      } catch (error) {
        input.remove();
        reject(error);
      }
    });
    input.addEventListener('cancel', () => finish(null));
    page.body.appendChild(input);
    input.click();
  });
}

/** @returns the waiting list's file for this device, in this plugin's own folder of the vault's config folder */
function makeFiles(plugin, setup) {
  const { vault } = plugin.app;
  const folder = (plugin.manifest && plugin.manifest.dir) || `${vault.configDir}/plugins/${PLUGIN_ID}`;
  return makePluginFiles({
    adapter: vault.adapter,
    filePath: `${folder}/${getFileName(getDeviceId(plugin.app))}`,
    seedPath: `${folder}/${SEED_FILE_NAME}`,
    normalizePath: setup.normalizePath || require('obsidian').normalizePath
  });
}

function setUpYouTubeLikes(plugin, setup) {
  const { Platform } = setup;
  if (!Platform) return null;
  const files = makeFiles(plugin, setup);
  // (the list is read first; then an earlier build's likes in this device's storage are brought in, once)
  const filesReady = files.load().then(() => void migrateOldLocalStorage({ app: plugin.app, files }));
  return registerYouTubeLikes(plugin, {
    ...setup,
    requestUrl: setup.requestUrl || require('obsidian').requestUrl,
    files,
    filesReady,
    pickFile: pickTextFile
  });
}

if (typeof module !== 'undefined') module.exports = { setUpYouTubeLikes, pickTextFile };
