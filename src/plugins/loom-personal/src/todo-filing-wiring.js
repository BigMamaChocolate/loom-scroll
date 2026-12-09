// caps: notes-read, notes-write
'use strict';
// Loom Personal: the Todo filer's wiring, PC only. An open Scratch Todo that belongs to an open project is filed
// into that project's note by the local Ollama model (shuttle/src/home/todo-filer.ts has the whole rule). This file
// makes the filer over this vault and says when it runs:
//   - when a Todo lands on the Scratch page on the PC (labelled there, or folded in from the phone): the page files
//     tell the hub (todo-filing-hub.ts), the hub runs the filer;
//   - once per plugin start, a little after the layout is ready, for the Todos not tried yet.
// A phone never installs it: nothing is matched and nothing is asked of a model there. The filed Todo shows the
// normal Obsidian Notice. plugin.todoFiler is the filer (run, takeBack); the model is read as plugin.ollama at each
// run.
// Test: node dev/loom/plugins/loom-personal/test/todo-filing-wiring.test.js
const { getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');
const { makePageFilesOf } = require('./page-files-of.js');
const { makeProjectIdeaProposer } = require('./project-idea-wiring.js');
const { makeTodoFiler } = require('../../../shuttle/src/home/todo-filer.ts');
const { makeTodoNoteEditor } = require('../../../shuttle/src/home/todo-note-editor.ts');
const { getOpenProjects } = require('../../../shuttle/src/home/open-projects.ts');
const { setTodoFilingHub, clearTodoFilingHub } = require('../../../shuttle/src/home/todo-filing-hub.ts');
const { VectorCache } = require('../../../bolts/src/vector-cache/vector-cache.ts');

const START_DELAY_MS = 30000; // (not while Obsidian is still opening and Ollama may be loading its models)
const CACHE_DIR = 'plugins/loom-personal/todo-vectors';

/** @param {any} adapter the vault adapter @param {string} dir the cache folder
 * @returns {{ exists: Function, readBinary: Function, writeBinary: Function }} the file calls the vector cache needs;
 * a write makes the folder first */
function makeCacheFiles(adapter, dir) {
  return {
    exists: (path) => adapter.exists(path),
    readBinary: (path) => adapter.readBinary(path),
    async writeBinary(path, bytes) {
      if (!(await adapter.exists(dir))) await adapter.mkdir(dir);
      await adapter.writeBinary(path, bytes);
    }
  };
}

/** Home reads the Scratch page's open Todos again (the filed one leaves its Todos card); a failure changes nothing.
 * @param {any} plugin */
async function refreshHomeTodos(plugin) {
  try {
    if (plugin.home && plugin.home.refreshTodos) await plugin.home.refreshTodos();
    // (an open Home swaps its Todos card for the fresh one, so the filed Todo leaves it at once)
    if (plugin.showFreshHomes) await plugin.showFreshHomes('todos');
  } catch {
    // (the card is read again the next time Home draws)
  }
}

/** @param {any} plugin @param {{ Notice: any, Platform: any, startDelayMs?: number }} deps
 * @returns {any} the filer, or null on a phone or where there is no desktop app */
function startTodoFiling(plugin, deps) {
  const { Platform } = deps;
  if (!Platform || Platform.isMobile || !Platform.isDesktopApp) return null;
  const { vault, metadataCache } = plugin.app;
  const files = {
    readScratchPage: () => makePageFilesOf(plugin).readScratchPage(),
    moveTodoIntoProject: (...args) => makePageFilesOf(plugin).moveTodoIntoProject(...args),
    markTodoTried: (...args) => makePageFilesOf(plugin).markTodoTried(...args)
  };
  const proposer = makeProjectIdeaProposer(plugin);
  const dir = `${vault.configDir}/${CACHE_DIR}`;
  const filer = makeTodoFiler({
    files,
    getProjects: () => getOpenProjects({ vault, metadataCache }, getFoldersOf(plugin.settings)),
    getOllama: () => plugin.ollama, // (read at each run)
    cache: new VectorCache(makeCacheFiles(vault.adapter, dir), dir),
    getEmbedModel: () => plugin.ollama.config().embedModel,
    noteEditor: makeTodoNoteEditor(vault),
    notify: (message) => new deps.Notice(message),
    afterChange: () => refreshHomeTodos(plugin),
    afterRun: () => proposer.propose() // (the project idea: what is still loose, once the filing is done)
  });
  const hub = { onTodoLanded: () => void filer.run(), filing: { takeBack: filer.takeBack } };
  setTodoFilingHub(hub);
  const timer = setTimeout(() => void filer.run(), deps.startDelayMs ?? START_DELAY_MS);
  if (timer && timer.unref) timer.unref(); // (a test process is not held open by the wait)
  plugin.register(() => {
    clearTimeout(timer);
    clearTodoFilingHub(hub); // (only this copy's own; a reloaded copy's filer stays)
  });
  Object.assign(plugin, { todoFiler: filer });
  return filer;
}

if (typeof module !== 'undefined') module.exports = { startTodoFiling, START_DELAY_MS };
