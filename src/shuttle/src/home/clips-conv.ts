// caps: none
// Shuttle: the conventions the jobs get, plus the clips folder read live from the plugin's settings
// (conv.clips.folder), so a change in the settings reaches the clip-summary job at once.
// getConvWithClips(conv, plugin) -> a copy of conv whose `clips` is { folder } of plugin.settings.clips (the default
// "Clippings" while the plugin has no settings yet), and whose folder names are read live too (folders-conv.ts).
// Tested in Node: test/home/clips-conv.test.js.
const { getCleanClips } = require('../look/clips-settings.ts');
const { getConvWithFolders } = require('./folders-conv.ts');

function getConvWithClips(conv: object, plugin: { settings?: { clips?: unknown } }): any {
  const wired = Object.defineProperties({}, Object.getOwnPropertyDescriptors(conv));
  Object.defineProperty(wired, 'clips', {
    enumerable: true,
    get: () => getCleanClips(plugin.settings && plugin.settings.clips)
  });
  return getConvWithFolders(wired, plugin);
}

if (typeof module !== 'undefined') module.exports = { getConvWithClips };
