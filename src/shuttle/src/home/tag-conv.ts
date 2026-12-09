// caps: none
// Shuttle: the conventions the tag cards run with: the build's conventions plus `cardTags` (the card -> tag table of
// the plugin's settings, read each time a job runs, so a changed tag counts at once).
//   getConvWithTagTable(conv, plugin) -> conv with the table: the Personal Home with an AI chosen
//   getConvWithCardTags(conv, plugin) -> the same plus `skipTagged` (the scroll leaves out #loom/never, #done and
//   loom-later notes): the Off Home
// Tested in Node: shuttle/test/home/tag-conv.test.js.
const { getCleanCardTags } = require('../../../bolts/src/tag-cards/tag-cards.ts');

function getConvWithTagTable(conv: object, plugin: { settings?: { cardTags?: unknown } }): any {
  const wired = Object.defineProperties({}, Object.getOwnPropertyDescriptors(conv));
  Object.defineProperty(wired, 'cardTags', {
    enumerable: true,
    get: () => getCleanCardTags(plugin.settings && plugin.settings.cardTags)
  });
  return wired;
}

function getConvWithCardTags(conv: object, plugin: { settings?: { cardTags?: unknown } }): any {
  const wired = getConvWithTagTable(conv, plugin);
  Object.defineProperty(wired, 'skipTagged', { enumerable: true, value: true });
  return wired;
}

if (typeof module !== 'undefined') module.exports = { getConvWithTagTable, getConvWithCardTags };
