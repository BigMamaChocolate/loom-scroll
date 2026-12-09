// caps: none
'use strict';
// Device state: the fast-changing settings (label cache, tide memory, undo log, last-visit time, the day Scratch was
// last promoted) stay on this device in Obsidian's local storage, so the synced data.json is written only when a real
// setting changed (iCloud turned every rewrite into a conflict copy). Your choices on cards are read from data.json
// and from its conflict copies, newest per card (decision-copies.js), so the file that wins a sync cannot lose one.
// The Apple calendar links stay synced, and the device record also remembers the last list saved here, so a synced
// file that arrives with an empty list cannot wipe them (remembered-calendar-links.js).
// Pure: the plugin hands in the file operations.
// Run: node dev/loom/plugins/loom-personal/test/device-state.test.js
const { getNewestDecisions, getClearedNext } = require('./decision-copies.js');
const { getWithRememberedLinks, getDeviceWithLinks } = require('./remembered-calendar-links.js');
const {
  CHANGED_ON_KEY,
  KEPT_KEY,
  getCleanStamps,
  getKept,
  getMergedWithKept,
  getKeptSnapshot,
  getStampsAfterSave
} = require('./newest-setting-wins.js');

// the settings that stay on this device: the rows flagged device in the table, and scratchRestOn (not a table row)
const { WH_DEVICE_KEYS } = require('../../../shuttle/src/look/look-settings.ts');
/** Settings keys that stay on this device. */
const DEVICE_KEYS = [...WH_DEVICE_KEYS, 'scratchRestOn'];

/**
 * @param {Record<string, any>} settings
 * @returns {{ synced: Record<string, any>, device: Record<string, any> }} the settings split in two; input untouched
 */
function getSplitSettings(settings) {
  const synced = {},
    device = {};
  for (const key of Object.keys(settings || {})) (DEVICE_KEYS.includes(key) ? device : synced)[key] = settings[key];
  return { synced, device };
}

/**
 * @param {Record<string, any>|null} dataJson the parsed data.json
 * @param {Record<string, any>|null} device the parsed device record
 * @returns {Record<string, any>|null} the raw object to normalise: the device record wins for a key it has, data.json
 *   fills the rest (one-time carry-over from older builds)
 */
function getMergedRaw(dataJson, device) {
  if (!dataJson && !device) return null;
  const merged = { ...(dataJson || {}) };
  for (const key of DEVICE_KEYS)
    if (device && Object.prototype.hasOwnProperty.call(device, key)) merged[key] = device[key];
  return merged;
}

/**
 * @param {Record<string, any>} synced the synced settings
 * @param {Record<string, number>} cleared the choices taken back (card key -> when)
 * @param {Record<string, number>} [changedOn] when each setting last changed (newest-setting-wins.js)
 * @returns {Record<string, any>} what data.json holds: the settings, with `decisionsCleared` and then `changedOn`
 *   last when there is any
 */
function getFileShape(synced, cleared, changedOn = getCleanStamps(synced[CHANGED_ON_KEY])) {
  const shaped = { ...synced };
  delete shaped.decisionsCleared;
  delete shaped[CHANGED_ON_KEY];
  if (Object.keys(cleared).length) shaped.decisionsCleared = cleared;
  if (Object.keys(changedOn).length) shaped[CHANGED_ON_KEY] = changedOn;
  return shaped;
}

/**
 * @param {Record<string, any>|null} dataJson the parsed data.json
 * @param {Record<string, any>[]} copies its parsed conflict copies, newest first
 * @returns {{ base: Record<string, any>|null, cleared: Record<string, number> }} data.json (the newest copy when it
 *   is gone) holding the newest choice per card, without `decisionsCleared`
 */
function getWithCopies(dataJson, copies) {
  const source = dataJson || copies[0] || null;
  const newest = getNewestDecisions([dataJson, ...copies]);
  if (!source) return { base: null, cleared: newest.cleared };
  const base = { ...source };
  delete base.decisionsCleared;
  if (source.decisions || Object.keys(newest.decisions).length) base.decisions = newest.decisions;
  return { base, cleared: newest.cleared };
}

/**
 * @param {{ base: Record<string, any>|null, device: Record<string, any>|null, isUsable: boolean }} input data.json
 *   (with its copies merged in), the device record, and whether local storage works
 * @returns {{ settings: Record<string, any>|null, guard: { changedOn: Record<string, number>, kept: any } }} the
 *   settings without `changedOn`, newest change per setting winning, and the state to keep for the next save
 */
function getLoadGuard({ base, device, isUsable }) {
  const file = base ? { ...base } : base;
  if (file) delete file[CHANGED_ON_KEY];
  const kept = isUsable && device ? getKept(device[KEPT_KEY]) : null;
  const merged = getMergedWithKept({
    file,
    fileStamps: getCleanStamps(base && base[CHANGED_ON_KEY]),
    kept,
    skip: DEVICE_KEYS
  });
  // (nothing is remembered when local storage cannot be used: the guard is simply off)
  const taken = isUsable ? getKeptSnapshot(merged.settings, merged.changedOn, DEVICE_KEYS) : null;
  return { settings: merged.settings, guard: { changedOn: merged.changedOn, kept: taken } };
}

/**
 * @param {{ synced: Record<string, any>, guard: { changedOn: Record<string, number>, kept: any }, now: number,
 *   isUsable: boolean }} input the synced settings being saved, the state from the last load or save, the time
 * @returns {{ changedOn: Record<string, number>, kept: any }} the state after this save: changed settings stamped
 */
function getSaveGuard({ synced, guard, now, isUsable }) {
  if (!isUsable || !guard.kept) return guard;
  const changedOn = getStampsAfterSave({
    settings: synced,
    kept: guard.kept,
    changedOn: guard.changedOn,
    skip: DEVICE_KEYS,
    now
  });
  return { changedOn, kept: getKeptSnapshot(synced, changedOn, DEVICE_KEYS) };
}

/** @param {Record<string, any>} device @param {{ kept: any }} guard @returns {Record<string, any>} with `syncedKept` */
function getDeviceWithKept(device, guard) {
  return guard.kept ? { ...device, [KEPT_KEY]: guard.kept } : device;
}

/** @param {(() => Promise<any[]>)|undefined} copies @returns {Promise<any[]>} none when they cannot be listed */
async function readCopies(copies) {
  try {
    return typeof copies === 'function' ? (await copies()) || [] : [];
  } catch (error) {
    return [];
  }
}

/**
 * @param {{ load: () => Promise<any>, save: (value: any) => Promise<void>, read?: () => Promise<any>,
 *   write?: (value: any) => Promise<void>, copies?: () => Promise<any[]>, now?: () => number }} io data.json
 *   (load/save), the device record (read/write), data.json's conflict copies (newest first) and the clock
 * @returns {{ loadAll: () => Promise<any>, saveAll: (settings: any) => Promise<void> }}
 */
function makeDeviceStore({ load, save, read, write, copies, now = Date.now }) {
  let lastSynced = '',
    lastDevice = '',
    isDeviceStoreUsable = typeof read === 'function' && typeof write === 'function',
    knownDecisions = {},
    cleared = {},
    guard = { changedOn: {}, kept: null }; // newest-setting-wins.js state (kept null: the guard is off)

  /** @returns {Promise<any>} the device record, or null (and the device store is given up) when it cannot be read */
  async function readDevice() {
    if (!isDeviceStoreUsable) return null;
    try {
      return (await read()) || null;
    } catch (error) {
      isDeviceStoreUsable = false;
      return null;
    }
  }

  async function loadAll() {
    const dataJson = await load();
    const device = await readDevice();
    const merged = getWithCopies(dataJson, await readCopies(copies));
    cleared = merged.cleared;
    knownDecisions = { ...((merged.base && merged.base.decisions) || {}) };
    // (what data.json holds now, so a choice that came from a copy is written by the next save)
    const split = getSplitSettings(dataJson);
    const onDisk = isDeviceStoreUsable ? split.synced : { ...split.synced, ...split.device };
    lastSynced = JSON.stringify(getFileShape(onDisk, (dataJson && dataJson.decisionsCleared) || {}));
    lastDevice = JSON.stringify(device || {});
    const guarded = getLoadGuard({ base: merged.base, device, isUsable: isDeviceStoreUsable });
    guard = guarded.guard;
    return getMergedRaw(getWithRememberedLinks(guarded.settings, device), device);
  }

  async function saveAll(settings) {
    const { synced, device: plain } = getSplitSettings(settings);
    guard = getSaveGuard({ synced, guard, now: now(), isUsable: isDeviceStoreUsable });
    const device = isDeviceStoreUsable ? getDeviceWithKept(getDeviceWithLinks(plain, settings), guard) : plain;
    const decisions = (settings && settings.decisions) || {};
    cleared = getClearedNext({ before: knownDecisions, after: decisions, cleared, now: now() });
    knownDecisions = { ...decisions };
    let toSave = synced;
    if (isDeviceStoreUsable) {
      const deviceText = JSON.stringify(device);
      try {
        if (deviceText !== lastDevice) await write(device);
        lastDevice = deviceText;
      } catch (error) {
        // local storage failed: keep the device keys in data.json as before, never lose state
        isDeviceStoreUsable = false;
      }
    }
    if (!isDeviceStoreUsable) toSave = { ...synced, ...plain };
    toSave = getFileShape(toSave, cleared, guard.changedOn);
    const text = JSON.stringify(toSave);
    if (text === lastSynced) return;
    await save(toSave);
    lastSynced = text;
  }

  return { loadAll, saveAll: makeSaveInOrder(saveAll) };
}

/**
 * Saves run one after the other, so two overlapping saves cannot write out of order.
 * @param {(settings: any) => Promise<void>} saveAll @returns {(settings: any) => Promise<void>} the ordered save
 */
function makeSaveInOrder(saveAll) {
  let chain = Promise.resolve();
  return (settings) => {
    const snapshot = JSON.parse(JSON.stringify(settings));
    const run = chain.then(() => saveAll(snapshot));
    chain = run.catch(() => {
      // (the caller sees its own error; a failed save must not block the next one)
    });
    return run;
  };
}

module.exports = { DEVICE_KEYS, getSplitSettings, getMergedRaw, makeDeviceStore };
