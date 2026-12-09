// caps: none
'use strict';
// Newest setting wins: a sync tool replaces data.json whole with whichever device saved last, so a stale copy can
// undo a setting changed on another device. Each synced setting gets a change time in data.json (`changedOn`, key ->
// ms), and this device remembers the settings it last saved or loaded with their times (`syncedKept`, in its
// device record).
// On load, per setting, the device's remembered value wins only when its time is strictly newer than the file's;
// otherwise the file wins, so a real, newer change from the other device (an emptied list too) comes through.
// Card choices (`decisions`, `decisionsCleared`) have their own per-card merge and are left alone. Pure.
// Run: node dev/loom/plugins/loom-personal/test/newest-setting-wins.test.js

/** The data.json key that holds the change times (never handed to the settings). */
const CHANGED_ON_KEY = 'changedOn';
/** The device record's key for the settings last saved or loaded here (never handed to the settings). */
const KEPT_KEY = 'syncedKept';
/** Keys this guard never touches. */
const LEFT_ALONE = ['decisions', 'decisionsCleared', CHANGED_ON_KEY];
/** A value that is never stamped: it has no time, so any value another device saved wins over it. The start card's
 * first-run word: a device's first load must not undo a 'done' saved elsewhere (the command's 'home' is stamped). */
const UNSTAMPED_VALUES = { firstRun: 'first' };

/** @typedef {{ values: Record<string, any>, changedOn: Record<string, number> }} Kept */

/** @param {unknown} value @returns {string} the value as JSON text; one fixed word for undefined */
const getText = (value) => (value === undefined ? 'undefined' : JSON.stringify(value));

/** @param {string} key @param {string[]} skip @returns {boolean} true when the guard looks after this setting */
const getIsGuarded = (key, skip) => !LEFT_ALONE.includes(key) && !skip.includes(key);

/**
 * @param {unknown} stamps a parsed `changedOn`
 * @returns {Record<string, number>} the usable times (finite and above 0), keys sorted so equal times give equal text
 */
function getCleanStamps(stamps) {
  const clean = {};
  if (!stamps || typeof stamps !== 'object' || Array.isArray(stamps)) return clean;
  for (const key of Object.keys(stamps).sort()) {
    const time = /** @type {any} */ (stamps)[key];
    if (typeof time === 'number' && Number.isFinite(time) && time > 0) clean[key] = time;
  }
  return clean;
}

/**
 * @param {unknown} kept a parsed `syncedKept` from the device record
 * @returns {Kept|null} the remembered settings, or null when there is none (or it is not usable)
 */
function getKept(kept) {
  const record = /** @type {any} */ (kept);
  if (!record || typeof record !== 'object' || !record.values || typeof record.values !== 'object') return null;
  return { values: record.values, changedOn: getCleanStamps(record.changedOn) };
}

/**
 * @param {{ file: Record<string, any>|null, fileStamps: Record<string, number>, kept: Kept|null,
 *   skip: string[] }} input the settings read from data.json (without `changedOn`), the change times data.json
 *   holds, what this device last saved or loaded (null on the first run, when the file simply wins) and keys never
 *   guarded (the device-only keys)
 * @returns {{ settings: Record<string, any>|null, changedOn: Record<string, number>, isDeviceWin: boolean }} the file
 *   with this device's value put back for each setting whose remembered time is strictly newer; the newest time per
 *   setting; and whether any device value won. The inputs are not changed.
 */
function getMergedWithKept({ file, fileStamps, kept, skip }) {
  const stamps = getCleanStamps(fileStamps);
  if (!kept) return { settings: file, changedOn: stamps, isDeviceWin: false };
  const settings = { ...(file || {}) };
  let isDeviceWin = false;
  for (const key of Object.keys(kept.changedOn)) {
    if (!getIsGuarded(key, skip)) continue;
    const deviceTime = kept.changedOn[key];
    if (deviceTime <= (stamps[key] || 0)) continue;
    const isSame = getText(settings[key]) === getText(kept.values[key]);
    if (!isSame) isDeviceWin = true;
    if (kept.values[key] === undefined) delete settings[key];
    else settings[key] = kept.values[key];
    stamps[key] = deviceTime;
  }
  if (!file && !isDeviceWin) return { settings: file, changedOn: getCleanStamps(stamps), isDeviceWin };
  return { settings, changedOn: getCleanStamps(stamps), isDeviceWin };
}

/**
 * @param {Record<string, any>|null} settings the settings as they are now
 * @param {Record<string, number>} changedOn the change times as they are now
 * @param {string[]} skip keys that are never guarded
 * @returns {Kept} a copy to remember: the guarded settings and their times
 */
function getKeptSnapshot(settings, changedOn, skip) {
  const values = {};
  for (const key of Object.keys(settings || {}))
    if (getIsGuarded(key, skip)) values[key] = JSON.parse(JSON.stringify(settings[key]));
  return { values, changedOn: getCleanStamps(changedOn) };
}

/**
 * @param {{ settings: Record<string, any>, kept: Kept, changedOn: Record<string, number>, skip: string[],
 *   now: number }} input the settings being saved, what this device last knew, the change times as they are now, keys
 *   never guarded, and the time to stamp with
 * @returns {Record<string, number>} the times with `now` for each guarded setting that differs from what this device
 *   last knew (a removed setting too); the others keep their time
 */
function getStampsAfterSave({ settings, kept, changedOn, skip, now }) {
  const stamps = getCleanStamps(changedOn);
  const keys = new Set([...Object.keys(settings || {}), ...Object.keys(kept.values)]);
  for (const key of keys) {
    if (!getIsGuarded(key, skip) || getText((settings || {})[key]) === getText(kept.values[key])) continue;
    if (key in UNSTAMPED_VALUES && (settings || {})[key] === UNSTAMPED_VALUES[key]) delete stamps[key];
    else stamps[key] = now;
  }
  return getCleanStamps(stamps);
}

module.exports = {
  CHANGED_ON_KEY,
  KEPT_KEY,
  getCleanStamps,
  getKept,
  getMergedWithKept,
  getKeptSnapshot,
  getStampsAfterSave
};
