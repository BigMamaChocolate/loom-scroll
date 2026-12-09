// caps: notes-write
'use strict';
// Loom Personal's tutorials: six tutorial projects that teach Loom and tick themselves.
//   startTutorials(plugin)  sets plugin.tutorials and listens. The notes are made once, when settings.tutorialsPending
//                           is up: first-run-wiring raises it in the same write as the start card's `firstRun`, on a
//                           vault that never had Loom, and nothing else ever does.
//   plugin.tutorials = { getPathOf(id), hasNote(id), didPlayVideo(), didPutCardAway(how), onSettingsSaved(), started }
// What the listeners watch (each is a real thing the person does, never a guess):
//   a note's tags / being a project / its boxes / a liked-video property   metadataCache "changed"
//   a picture put in the art folder                                        vault "create"
//   a thought typed, labelled or ticked on the Scratch page                metadataCache "changed" for the page
//   a calendar or Pinterest board saved                                    the settings save (onSettingsSaved)
//   a video played, a card put to Later or Never                           Home calls didPlayVideo / didPutCardAway
// The listeners start once every note has an index (so notes that were already there never count) and every write
// goes through one queue. Tested in Node: the door (test/tutorial-notes-door.test.js), the watcher
// (test/tutorial-watcher.test.js) and the bolts they use.
const { getTutorialNotesToMake } = require('../../../bolts/src/tutorials/tutorial-plan.ts');
const { SIGNALS } = require('../../../bolts/src/tutorials/tutorial-list.ts');
const { getCleanCardTags } = require('../../../bolts/src/tag-cards/tag-cards.ts');
const { getWhArtList } = require('../../../bolts/src/work-plugin-rules/work-plugin-rules.ts');
const { getWhIsImagePath } = require('../../../tapestry/src/art/images.ts');
const { getCleanScratchLabels, getLabelTags } = require('../../../shuttle/src/look/scratch-labels-settings.ts');
const { getVaultPath } = require('../../../shuttle/src/home/vault-path.ts');
const { makeTutorialNotes } = require('./tutorial-notes-door.js');
const { makeTutorialWatcher } = require('./tutorial-watcher.js');
const { startFoldingProperties } = require('./tutorial-properties-fold.js');

const { getScratchPageOf, getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');
/** @param {any} plugin @returns {string} the Start here folder as named now */
const getStartFolder = (plugin) => getFoldersOf(plugin.settings).startHere;
const LATER = 'later';
const NEVER = 'never';

/** @param {any} plugin @returns {string} where the Scratch page is */
const getScratchPath = (plugin) => getVaultPath(getScratchPageOf(plugin.settings));

/** @param {any} plugin @returns {any} the watcher, over the plugin's settings */
function makeWatcherOf(plugin) {
  return makeTutorialWatcher({
    getCardTags: () => getCleanCardTags(plugin.settings && plugin.settings.cardTags),
    getLabelTags: () => getLabelTags(getCleanScratchLabels(plugin.settings && plugin.settings.scratchLabels)),
    getScratchPath: () => getScratchPath(plugin),
    isTutorialPath: (path) => path.startsWith(`${getStartFolder(plugin)}/`)
  });
}

/** @param {any} adapter @param {string} path @returns {Promise<string>} the file's text; empty when it is not there */
async function readOrEmpty(adapter, path) {
  try {
    return (await adapter.exists(path)) ? await adapter.read(path) : '';
  } catch (error) {
    return '';
  }
}

/** @param {any} plugin @param {any} watcher @returns {Promise<void>} the watcher's baseline: every note as it is now */
async function seedWatcher(plugin, watcher) {
  const { vault, metadataCache } = plugin.app;
  const notes = {};
  for (const file of vault.getMarkdownFiles()) notes[file.path] = metadataCache.getFileCache(file);
  const scratchPath = getScratchPath(plugin);
  const scratchText = await readOrEmpty(vault.adapter, scratchPath);
  watcher.seed({ notes, scratchText, settings: plugin.settings });
}

/** @param {any} app @returns {Promise<void>} resolves once every note has an index (at once when it already does) */
function getWhenIndexed(app) {
  const { vault, metadataCache } = app;
  const isIndexed = () => vault.getMarkdownFiles().every((file) => !!metadataCache.getFileCache(file));
  if (isIndexed()) return Promise.resolve();
  return new Promise((resolve) => {
    const ref = metadataCache.on('resolved', () => {
      metadataCache.offref(ref);
      resolve();
    });
  });
}

/** The six notes, made only while the first run's flag is up; then the flag goes down for good (never recreated, even
 * after a person removes a tutorial).
 * @param {any} plugin @param {any} door */
async function makeNotesOnce(plugin, door) {
  if (plugin.settings.tutorialsPending !== true) return;
  const { vault } = plugin.app;
  const wantedPaths = getTutorialNotesToMake(true, [], getStartFolder(plugin)).map((note) => note.path);
  const existing = wantedPaths.filter((path) => vault.getAbstractFileByPath(path));
  await door.createMissingNotes(getTutorialNotesToMake(true, existing, getStartFolder(plugin)));
  Object.assign(plugin.settings, { tutorialsPending: false });
  await plugin.saveData(plugin.settings);
}

/** @param {any} plugin @param {(job: any) => any} queueJob the one queue @param {any} watcher the listeners */
function listen(plugin, queueJob, watcher) {
  const { vault, metadataCache } = plugin.app;
  plugin.registerEvent(
    metadataCache.on('changed', (file, text, cache) => {
      const status = cache && cache.frontmatter && cache.frontmatter.status;
      queueJob({ change: { file, text, status } });
      queueJob({ signals: watcher.noteChanged(file.path, text, cache) });
    })
  );
  plugin.registerEvent(
    vault.on('create', (file) => {
      if (file.extension === 'md') watcher.noteCreated(file.path);
      const folder = (plugin.settings.art && plugin.settings.art.folder) || '';
      if (getWhArtList([file], folder, getWhIsImagePath).length) queueJob({ signals: [SIGNALS.artPictureAdded] });
    })
  );
}

/** @param {any} door @returns {(job: any) => Promise<void>} runs jobs one after another, so two writes to one tutorial
 * note never overlap; a job that fails is logged and the next one still runs */
function makeJobQueue(door) {
  let queue = Promise.resolve();
  return (job) => {
    queue = queue
      .then(async () => {
        for (const signal of job.signals || []) await door.tick(signal);
        if (job.change) await door.updateAfterChange(job.change.file, job.change.text, job.change.status);
      })
      .catch((error) => console.error('Loom: a tutorial could not be updated', error));
    return queue;
  };
}

/** @param {any} plugin sets plugin.tutorials and starts listening */
function startTutorials(plugin) {
  const { vault, fileManager } = plugin.app;
  const door = makeTutorialNotes({
    vault,
    fileManager,
    now: () => Date.now(),
    getFolder: () => getStartFolder(plugin)
  });
  const watcher = makeWatcherOf(plugin);
  const queueJob = makeJobQueue(door);
  const state = { isStarted: false };
  Object.assign(plugin, {
    tutorials: {
      getPathOf: door.getPathOf,
      hasNote: door.hasNote,
      didPlayVideo: () => queueJob({ signals: [SIGNALS.videoPlayed] }),
      didPutCardAway: (how) =>
        how === LATER || how === NEVER ? queueJob({ signals: [SIGNALS.cardLaterOrNever] }) : undefined,
      onSettingsSaved: () =>
        state.isStarted ? queueJob({ signals: watcher.settingsSaved(plugin.settings) }) : undefined,
      get isStarted() {
        return state.isStarted;
      }
    }
  });
  plugin.app.workspace.onLayoutReady(async () => {
    await makeNotesOnce(plugin, door);
    await getWhenIndexed(plugin.app);
    await seedWatcher(plugin, watcher);
    listen(plugin, queueJob, watcher);
    startFoldingProperties(plugin);
    state.isStarted = true;
  });
}

module.exports = { startTutorials };
