// caps: notes-read, notes-write
'use strict';
// Loom Personal: the project idea's wiring. Several loose Scratch todos that look alike become a proposal on Home
// ("Make a project 'Sleep gear'?"; shuttle/src/home/todo-project-proposer.ts and project-idea-maker.ts have the rules).
//   startProjectIdea(plugin)         every device: plugin.projectIdeaMaker, what Yes on the card runs (no model needed)
//   makeProjectProposer(plugin)      PC only (the Todo filer calls it at the end of a run): the proposer over the local
//                                    model; the proposal is saved in plugin.settings.projectIdea (data.json)
// A phone sees a proposal only when data.json has synced to it and the plugin was reloaded there; it never makes one.
// Tested through its parts (shuttle/test/home/project-idea-maker.test.js, todo-project-proposer.test.js).
const { makeProjectIdeaMaker } = require('../../../shuttle/src/home/project-idea-maker.ts');
const { makeProjectProposer } = require('../../../shuttle/src/home/todo-project-proposer.ts');
const { makeTodoNoteEditor } = require('../../../shuttle/src/home/todo-note-editor.ts');
const { getOpenProjects } = require('../../../shuttle/src/home/open-projects.ts');
const { getCleanProjectIdea } = require('../../../shuttle/src/home/project-idea-setting.ts');
const { makePageFilesOf } = require('./page-files-of.js');

const { getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');

/** @param {any} plugin @returns {{ get: Function, save: Function }} the setting's store (saved to data.json) */
function makeStore(plugin) {
  return {
    get: () => getCleanProjectIdea(plugin.settings && plugin.settings.projectIdea),
    save: async (next) => {
      Object.assign(plugin.settings, { projectIdea: next });
      await plugin.saveData(plugin.settings);
    }
  };
}

/** Home reads the Scratch page again and swaps its cards (the proposal and the Todos card). @param {any} plugin */
async function refreshHome(plugin) {
  try {
    if (plugin.home && plugin.home.refreshTodos) await plugin.home.refreshTodos();
    if (plugin.showFreshHomes) await plugin.showFreshHomes('todos');
  } catch {
    // (Home reads again the next time it draws)
  }
}

/** @param {any} plugin @returns {any} the maker, also set as plugin.projectIdeaMaker */
function startProjectIdea(plugin) {
  const { vault, metadataCache } = plugin.app;
  const maker = makeProjectIdeaMaker({
    files: {
      readScratchPage: () => makePageFilesOf(plugin).readScratchPage(),
      moveTodoIntoProject: (...args) => makePageFilesOf(plugin).moveTodoIntoProject(...args)
    },
    getProjects: () => getOpenProjects({ vault, metadataCache }, getFoldersOf(plugin.settings)),
    getProjectsFolder: () => getFoldersOf(plugin.settings).projects,
    noteEditor: makeTodoNoteEditor(vault),
    createNote: async (path, text) => {
      try {
        const folder = path.slice(0, path.lastIndexOf('/'));
        if (!vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);

        await vault.create(path, text);
        return true;
      } catch {
        return false;
      }
    },
    isNoteThere: (path) => !!vault.getAbstractFileByPath(path),
    store: makeStore(plugin),
    afterChange: () => void refreshHome(plugin)
  });
  Object.assign(plugin, { projectIdeaMaker: maker });
  return maker;
}

/** @param {any} plugin @returns {any} the proposer (propose() at the end of a Todo filer run); the model is read as
 * plugin.ollama at each run */
function makeProjectIdeaProposer(plugin) {
  return makeProjectProposer({
    files: { readScratchPage: () => makePageFilesOf(plugin).readScratchPage() },
    getOllama: () => plugin.ollama,
    store: makeStore(plugin),
    getDecisions: () => (plugin.settings && plugin.settings.decisions) || {},
    afterChange: () => void refreshHome(plugin)
  });
}

module.exports = { startProjectIdea, makeProjectIdeaProposer };
