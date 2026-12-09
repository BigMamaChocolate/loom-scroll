// caps: notes-read
'use strict';
// Loom Personal: the Scratch page files over this vault's Scratch page (no engine hand-over), made fresh at each use so
// a changed page path or label name is honoured. Shared by the Todo filer's and the project idea's wiring.
const { makeScratchPageFiles } = require('../../../shuttle/src/home/scratch-page-files.ts');
const { getCleanScratchLabels, getLabelTags } = require('../../../shuttle/src/look/scratch-labels-settings.ts');

const { getScratchPageOf, getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');

/** @param {any} plugin @returns {any} the page files over this vault's Scratch page */
function makePageFilesOf(plugin) {
  const names = getCleanScratchLabels(plugin.settings && plugin.settings.scratchLabels);
  return makeScratchPageFiles({
    adapter: plugin.app.vault.adapter,
    pagePath: getScratchPageOf(plugin.settings),
    folders: getFoldersOf(plugin.settings),
    labelTags: getLabelTags(names)
  });
}

module.exports = { makePageFilesOf };
