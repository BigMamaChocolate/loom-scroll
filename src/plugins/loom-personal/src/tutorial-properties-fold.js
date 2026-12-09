// caps: none
'use strict';
// Loom Personal: a tutorial note opens with Obsidian's Properties folded. Obsidian folds a note's properties through
// its editor's own setCollapse; only a note in the tutorial folder is folded, every other note keeps what it had.
//   startFoldingProperties(plugin)  folds the properties of a tutorial note each time one is opened
const { TUTORIALS } = require('../../../bolts/src/tutorials/tutorial-list.ts');
const { getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');
const { getTutorialPath } = require('../../../bolts/src/tutorials/tutorial-note-text.ts');

const MARKDOWN_VIEW = 'markdown';
/** @param {any} plugin @returns {string[]} where the tutorial notes live now */
const getTutorialPaths = (plugin) =>
  TUTORIALS.map((tutorial) => getTutorialPath(tutorial, getFoldersOf(plugin.settings).startHere));

/** Folds the properties of every open view of this note. @param {any} workspace @param {string} path */
function foldPropertiesOf(workspace, path) {
  for (const leaf of workspace.getLeavesOfType(MARKDOWN_VIEW)) {
    const view = leaf.view;
    if (view && view.file && view.file.path === path && view.metadataEditor) view.metadataEditor.setCollapse(true);
  }
}

/** @param {any} plugin */
function startFoldingProperties(plugin) {
  const { workspace } = plugin.app;
  plugin.registerEvent(
    workspace.on('file-open', (file) => {
      if (file && getTutorialPaths(plugin).includes(file.path)) foldPropertiesOf(workspace, file.path);
    })
  );
}

module.exports = { startFoldingProperties };
