// caps: none
// Bolts (pure) rule: a note the engine filed in Sources is the raw material for Zettels, so it is never "thin" (a stub
// to fill in). Used by the `thin` job and by the older Work Home feed builder (zones.js), so the rule lives in one
// place.
const { getFolderNames, getFolderPattern } = require('../folder-names/folder-names.ts');

/** @param {{ path: string }} note @param {any} [conv] the conventions (they carry the Sources folder as named now)
 * @returns {boolean} whether the note sits in Sources */
const isSourceNote = (note, conv) => getFolderPattern(getFolderNames(conv && conv.folders).sources).test(note.path);

/** @param {string} text @returns {boolean} whether the front matter says `type: screenshot` (a phone shot) */
const isScreenshotText = (text) => /^---\n(?:[^\n]*\n)*?type:\s*screenshot\s*\n(?:[^\n]*\n)*?---/.test(String(text));

if (typeof module !== 'undefined') module.exports = { isSourceNote, isScreenshotText };
