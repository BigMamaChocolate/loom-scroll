// caps: none
// Scratch: a low-friction landing folder for quick notes. Where a new note lands. Pure functions (tested in Node:
// test/scratch/scratch.test.js); the plugin does the file work. Nothing here deletes anything.
// (With no hub folder a Home box park lands here as Scratch/<stamp>-capture.md, home-box-methods.js getDoors(),
// and the phone's parks are drained here under their own <stamp>-phone.md names,
// plugin.js movePhoneParks().)

const SCRATCH_FOLDER = 'Scratch';
const TWO_DIGITS = 2;

/** @param {Date} moment @returns {string} YYYYMMDD-HHMMSS, local time */
function getScratchStamp(moment) {
  const pad = (count) => String(count).padStart(TWO_DIGITS, '0');
  const day = `${moment.getFullYear()}${pad(moment.getMonth() + 1)}${pad(moment.getDate())}`;
  return `${day}-${pad(moment.getHours())}${pad(moment.getMinutes())}${pad(moment.getSeconds())}`;
}

/** @param {string} base path without the .md ending @param {(path: string) => boolean} isTaken
 * @returns {string} base + ".md", or base-2.md, base-3.md ... the first free one */
function getFreeMarkdownPath(base, isTaken) {
  let path = `${base}.md`;
  for (let count = 2; isTaken(path); count++) path = `${base}-${count}.md`;
  return path;
}

/** @param {string} stamp YYYYMMDD-HHMMSS @param {(path: string) => boolean} isTaken
 * @param {string} [folder] the Scratch folder (the setting; default Scratch)
 * @returns {string} the path of a new empty Scratch note */
function getScratchNotePath(stamp, isTaken, folder = SCRATCH_FOLDER) {
  return getFreeMarkdownPath(`${folder}/${stamp}`, isTaken);
}

if (typeof module !== 'undefined') {
  module.exports = {
    SCRATCH_FOLDER,
    getScratchStamp,
    getScratchNotePath
  };
}
