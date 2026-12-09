// caps: notes-read, notes-write, outside-vault, local-model
// The "Sort old screenshots" command (fix 7.3): opens the batch page for the screenshots waiting in review. This file
// only wires: the rows come from the sort-waiting-screenshots bolt (read the next, file by the answers), the
// guesses from the local model (kind and topics, run ahead, never blocking), the window from Tapestry.
// makeSortJob(plugin, deps) -> the job the window takes:
//   { kinds, topics, getNameHelpers, loadBatch, fileRows }
// openSortPage(plugin, deps) opens the window.
// deps = { Modal, shots, askModel?, engineHandOver?, SortWaitingScreenshotsModal? } as registerShotCommands has them.
const {
  makeSortWaitingScreenshotsModalOf
} = require('../../../tapestry/src/windows/show-sort-waiting-screenshots-window.ts');
const { makeTopicSuggester } = require('../../../shuttle/src/home/topic-intake.ts');
const { findPeople } = require('../../../bolts/src/file-screenshot-notes/file-screenshot-notes.ts');
const { getNameGuess } = require('../../../bolts/src/guess-note-name/guess-note-name.ts');
const { getTitleGuess } = require('../../../bolts/src/make-notes-from-kind/make-notes-from-kind.ts');
const { getCleanTopics } = require('../../../shuttle/src/home/topic-tags.ts');
const { getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');

const { makeRunningGuard } = require('../../../bolts/src/inbox-record/running-guard.ts');

const BATCH_SIZE = 20;

/** The approved topic list, from the plugin's settings (empty until the user approves one). */
const getTopics = (plugin) => getCleanTopics(plugin.settings.topics);

/** The kind guess; a guess that fails is no guess (the row then waits on Skip until the user tags it). */
async function getKindGuess(shot, guessers) {
  if (!guessers.kind) return null;
  try {
    return await guessers.kind.get(shot.hash, shot.body);
  } catch (error) {
    return null;
  }
}

/** One row's guess: the kind and the topics, each failing to nothing (the topic suggester never throws). */
async function makeGuess(shot, guessers) {
  const [kind, topics] = await Promise.all([
    getKindGuess(shot, guessers),
    guessers.topics ? guessers.topics('Screenshot', shot.body) : []
  ]);
  return { kind, topics };
}

/**
 * What a row's name field is fed with (as the review window's): the rules' guess, the local model's (with a model) and
 * the People notes a name matches.
 */
function getNameHelpers(plugin, deps, row) {
  const lookUp = deps.shots.findPeople || findPeople;
  const helpers = { titleGuess: (kind) => getTitleGuess(kind, row.body) };
  if (deps.askModel) helpers.nameGuess = (kind) => getNameGuess({ kind, text: row.body }, deps.askModel);
  helpers.findPeople = (name) => lookUp(plugin.app.vault.adapter, name, getFoldersOf(plugin.settings));
  return helpers;
}

function makeSortJob(plugin, deps) {
  const { shots } = deps;
  const guard = deps.intakeGuard || makeRunningGuard();
  const guessers = {
    kind: deps.askModel ? shots.makeKindGuesser(deps.askModel) : undefined,
    topics: deps.askModel
      ? makeTopicSuggester({ askModel: deps.askModel, getTopics: () => getTopics(plugin) })
      : undefined
  };
  const getVault = () => ({ adapter: plugin.app.vault.adapter, outside: undefined });
  return {
    kinds: shots.SHOT_KINDS,
    topics: getTopics(plugin),
    getNameHelpers: (row) => getNameHelpers(plugin, deps, row),
    loadBatch: async (already) => {
      const batch = await shots.readBatch(getVault(), { size: BATCH_SIZE, dealt: already });
      for (const shot of batch) if (guessers.kind) guessers.kind.start(shot.hash, shot.body);
      return batch.map((shot) => ({ hash: shot.hash, body: shot.body, guess: makeGuess(shot, guessers) }));
    },
    fileRows: async (answers) => {
      // the same guard as Bring in: one intake is never filed by both at once
      const run = await guard.run(() =>
        shots.applyBatchAnswers(getVault(), answers, {
          handOver: deps.engineHandOver,
          folders: getFoldersOf(plugin.settings)
        })
      );
      if (!run.ran) throw new Error('Bringing in is running. Try again in a moment.');
      return run.result;
    }
  };
}

function openSortPage(plugin, deps) {
  const SortModal = deps.SortWaitingScreenshotsModal || makeSortWaitingScreenshotsModalOf(deps.Modal);
  new SortModal(plugin.app, makeSortJob(plugin, deps)).open();
}

/** Adds the palette command. */
function registerSortCommand(plugin, deps) {
  plugin.addCommand({
    id: 'sort-old-screenshots',
    name: 'Sort old screenshots',
    callback: () => openSortPage(plugin, deps)
  });
}

if (typeof module !== 'undefined') module.exports = { makeSortJob, openSortPage, registerSortCommand };
