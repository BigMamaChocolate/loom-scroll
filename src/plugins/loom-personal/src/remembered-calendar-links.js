// caps: none
'use strict';
// Remembered calendar links: the Apple calendar links stay in the synced data.json, and this device also remembers the
// last list it saved (in its device record). A sync tool replaces data.json whole with whichever device saved last, so
// a copy from a device with no link arrives with an empty list; on load the remembered links then stand in for it.
// Only a save on this device empties the memory, so a link removed here stays removed. The link is a secret: nothing
// here logs or shows it. Pure.
// Run: node dev/loom/plugins/loom-personal/test/remembered-calendar-links.test.js
const LINKS_KEY = 'calendarLinks';
/** The device record's key for the links this device last saved (never handed to the settings). */
const REMEMBERED_LINKS_KEY = 'calendarLinksRemembered';

/** @param {any} entry @returns {boolean} true for an entry that holds a link */
const getIsLink = (entry) =>
  Boolean(entry) && typeof entry === 'object' && typeof entry.link === 'string' && entry.link.trim() !== '';

/** @param {unknown} list @returns {boolean} true when the list holds at least one link */
function getHasLinks(list) {
  return Array.isArray(list) && list.some(getIsLink);
}

/**
 * @param {Record<string, any>|null} dataJson the parsed data.json
 * @param {Record<string, any>|null} device the parsed device record
 * @returns {Record<string, any>|null} data.json, with the remembered links in place of a missing or empty list; the
 *   same object when nothing changes
 */
function getWithRememberedLinks(dataJson, device) {
  const remembered = device && device[REMEMBERED_LINKS_KEY];
  if (!getHasLinks(remembered) || getHasLinks(dataJson && dataJson[LINKS_KEY])) return dataJson;
  return { ...(dataJson || {}), [LINKS_KEY]: remembered };
}

/**
 * @param {Record<string, any>} device the device record about to be written
 * @param {Record<string, any>|null} settings the settings being saved
 * @returns {Record<string, any>} the record with the saved links remembered; no key when there are none
 */
function getDeviceWithLinks(device, settings) {
  const links = settings && settings[LINKS_KEY];
  return getHasLinks(links) ? { ...device, [REMEMBERED_LINKS_KEY]: links } : { ...device };
}

module.exports = { REMEMBERED_LINKS_KEY, getHasLinks, getWithRememberedLinks, getDeviceWithLinks };
