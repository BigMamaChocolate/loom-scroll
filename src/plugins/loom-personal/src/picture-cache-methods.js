// caps: notes-read
// Loom Personal's small copies of the vault's pictures for Home: the in-memory thumbs (art/picture-thumbs.ts), the disk
// cache beside them (bolts picture-cache: <plugin folder>/picture-cache-<device id>) and the port the job works
// through. getPictureCacheMethods() returns methods that the plugin class takes on (Object.assign onto its prototype),
// so `this` is the plugin.
'use strict';
const {
  makePictureThumbs,
  getThumbMaxPx,
  makeThumbBytes,
  takeThumbBytes
} = require('../../../tapestry/src/art/picture-thumbs.ts');
const { makePictureCacheStore } = require('../../../bolts/src/picture-cache/picture-cache-store.ts');
const { getCacheExtension } = require('../../../bolts/src/picture-cache/picture-cache.ts');
const { makePicturePort } = require('../../../shuttle/src/home/home-picture-port.ts');

/** The vault file at a path and its mtime (0 when it is not there). */
const getMtimeOf = (vault, path) => {
  const file = vault.getAbstractFileByPath(path);
  return file && file.stat ? file.stat.mtime : 0;
};

/** Read a vault file's bytes, null when it is not there. */
const readBytesOf = async (vault, path) => {
  const file = vault.getAbstractFileByPath(path);
  return file ? vault.readBinary(file) : null;
};

/** Write a copy that was made in memory to the disk cache (a copy that cannot be written is made again later). */
function keepOnDisk({ store, vault }, path, url) {
  const ext = getCacheExtension(path);
  if (!ext) return;
  takeThumbBytes(url)
    .then((bytes) => (bytes ? store.keep(path, { mtime: getMtimeOf(vault, path), ext }, bytes) : undefined))
    .catch(() => {
      // (no disk copy this time: the in-memory one keeps showing)
    });
}

const DEVICE_ID_KEY = 'loom-personal-device-id'; // this vault's local-storage name for this device
const ID_BASE = 36,
  ID_START = 2,
  ID_END = 10;

/** @param {any} app @returns {string} this device's id, made once and kept in local storage ('' when there is none) */
function getDeviceId(app) {
  try {
    if (typeof app.loadLocalStorage !== 'function' || typeof app.saveLocalStorage !== 'function') return '';
    const kept = app.loadLocalStorage(DEVICE_ID_KEY);
    if (kept) return String(kept);
    const made = Math.random()
      .toString(ID_BASE)
      .slice(ID_START, ID_END)
      .padEnd(ID_END - ID_START, '0');
    app.saveLocalStorage(DEVICE_ID_KEY, made);
    return made;
  } catch (error) {
    return '';
  }
}

/**
 * The disk cache's folder: one per device (<plugin folder>/picture-cache-<device id>), so two devices never write
 * the same index.json (a sync service that cannot merge made a conflict copy of every write). With no local storage
 * it is the shared <plugin folder>/picture-cache as before.
 * @param {any} plugin @returns {string}
 */
function getCacheFolder(plugin) {
  const deviceId = getDeviceId(plugin.app);
  return plugin.manifest.dir + '/picture-cache' + (deviceId ? '-' + deviceId : '');
}

/** @returns {object} the picture cache methods, for Object.assign onto the plugin class */
function getPictureCacheMethods() {
  return {
    // The small copies of the vault's pictures Home shows (art/picture-thumbs.ts); one per plugin, made on first use. A
    // copy made ahead on disk answers at once; a miss makes it here and writes it to the disk for next time.

    /** @this {any} the plugin */
    pictureThumbs() {
      if (this.thumbs) return this.thumbs;
      const vault = this.app.vault,
        store = this.pictureCacheStore();
      this.thumbs = makePictureThumbs({
        read: (path) => readBytesOf(vault, path),
        mtimeOf: (path) => getMtimeOf(vault, path),
        maxPx: this.pictureMaxPx(),
        disk: { urlOf: (path, mtime) => store.urlOf(path, mtime) },
        keep: (path, url) => keepOnDisk({ store, vault }, path, url)
      });
      return this.thumbs;
    },

    // The disk cache's folder and index; one per plugin. The index is read in the background on first use (a card
    // shown before that makes its copy in memory as before).

    /** @this {any} the plugin */
    pictureCacheStore() {
      if (this.pictureStore) return this.pictureStore;
      this.pictureStore = makePictureCacheStore(this.app.vault.adapter, getCacheFolder(this));
      this.pictureStore.load().catch(() => {
        // (an index that cannot be read is the same as none: copies are made again)
      });
      return this.pictureStore;
    },

    // A small copy that failed to show on this device is not handed out again (the original shows; a new one is made).

    /** @this {any} the plugin */
    pictureBad(path) {
      this.pictureCacheStore().markBad(path);
    },

    /** @this {any} the plugin */
    pictureMaxPx() {
      return getThumbMaxPx({ screenW: window.screen.width, dpr: window.devicePixelRatio || 1 });
    },

    // The picture-cache job's port (the home wire hands it the stored findings).

    /** @this {any} the plugin */
    picturePort(getFindings) {
      const vault = this.app.vault;
      return makePicturePort({
        findings: getFindings,
        resolveImage: (link, from) => this.resolveImage(link, from),
        mtimeOf: (path) => getMtimeOf(vault, path),
        readBinary: (path) => readBytesOf(vault, path),
        makeBytes: makeThumbBytes,
        store: this.pictureCacheStore(),
        maxPx: this.pictureMaxPx()
      });
    }
  };
}

module.exports = { DEVICE_ID_KEY, getDeviceId, getPictureCacheMethods };
