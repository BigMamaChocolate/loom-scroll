// caps: none
// Bolts helper: whether a note carries a tag in its front matter `tags:`. Only the properties count, never a #tag typed
// in the body (those are in `note.tags`, which mixes both), so a mark can be put on a note on purpose.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { getNoteTags } = require('../zones/zones-text.js');

/** @param {{ fm?: any }} note @param {string} tag the tag, any letter case, with or without "#"
 * @returns {boolean} true when the note's front matter tags hold it */
const getHasFrontMatterTag = (note, tag) =>
  getNoteTags(note && note.fm).includes(String(tag).replace(/^#/, '').trim().toLowerCase());

if (typeof module !== 'undefined') module.exports = { getHasFrontMatterTag };
