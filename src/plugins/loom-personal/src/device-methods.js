// caps: notes-write
// Loom Personal's loadData / saveData: label cache, tide memory, undo and the last visit stay on this device
// (Obsidian's vault-scoped local storage, on desktop and mobile); data.json is written only when a real setting
// changed, because iCloud made a conflict copy of every rewrite. Those copies are read on load, so a choice only a
// copy still has is not lost (decision-copies.js). getDeviceMethods() returns methods that the plugin
// class takes on (Object.assign onto its prototype), so `this` is the plugin and every existing loadData/saveData
// caller goes through. It also hands over saveSettings (settings-save-methods.js), which sits on top of saveData and
// replaces the plugin class's own older one: a save draws the open Homes only when a setting Home shows changed.
'use strict';
const { Plugin } = require('obsidian');
const { makeDeviceStore } = require('./device-state.js');
const { getSettingsSaveMethods } = require('./settings-save-methods.js');

const { isDataCopyName } = require('./decision-copies.js');

const DEVICE_STORE_KEY = 'loom-personal-device'; // this vault's local-storage record of the device-only settings

/**
 * data.json's sync conflict copies in the plugin folder ("data 2.json", "data(1).json"), parsed, newest first. An
 * empty one (a placeholder that is not on this device) and one that cannot be read are skipped. Nothing is written.
 * @param {any} plugin @returns {Promise<any[]>}
 */
async function readDataCopies(plugin) {
  const adapter = plugin.app && plugin.app.vault && plugin.app.vault.adapter,
    folder = plugin.manifest && plugin.manifest.dir;
  if (!adapter || !folder || typeof adapter.list !== 'function') return [];
  const listed = await adapter.list(folder);
  const paths = ((listed && listed.files) || []).filter((path) => isDataCopyName(path.split('/').pop()));
  const found = (await Promise.all(paths.map((path) => readOneCopy(adapter, path)))).filter(Boolean);
  return found.sort((one, other) => other.mtime - one.mtime).map((entry) => entry.parsed);
}

/** @param {any} adapter @param {string} path @returns {Promise<{ mtime: number, parsed: any }|null>} null: skipped */
async function readOneCopy(adapter, path) {
  try {
    const stat = await adapter.stat(path);
    if (!stat || !stat.size) return null;
    return { mtime: stat.mtime, parsed: JSON.parse(await adapter.read(path)) };
  } catch (error) {
    return null; // (a copy that cannot be read is skipped)
  }
}

/** @returns {object} loadData and saveData, for Object.assign onto the plugin class */
function getDeviceMethods() {
  const stores = new WeakMap(); // one device store per plugin
  /** @param {any} plugin @returns {any} the plugin's device store, made on first use */
  const getStore = (plugin) => {
    if (!stores.has(plugin))
      stores.set(
        plugin,
        makeDeviceStore({
          load: () => Plugin.prototype.loadData.call(plugin),
          save: (value) => Plugin.prototype.saveData.call(plugin, value),
          read: async () => plugin.app.loadLocalStorage(DEVICE_STORE_KEY),
          write: async (value) => plugin.app.saveLocalStorage(DEVICE_STORE_KEY, value),
          copies: () => readDataCopies(plugin)
        })
      );
    return stores.get(plugin);
  };
  return {
    ...getSettingsSaveMethods(),

    /** @this {any} the plugin */
    loadData() {
      return getStore(this).loadAll();
    },

    /** @this {any} the plugin */
    saveData(settings) {
      return getStore(this).saveAll(settings);
    }
  };
}

module.exports = { DEVICE_STORE_KEY, getDeviceMethods };
