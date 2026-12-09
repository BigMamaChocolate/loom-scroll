// caps: notes-read, notes-write, outside-vault
// Loom Personal's commands. registerPersonalCommands(plugin, deps) adds every palette command.
//   deps = { Notice, Modal, AddNoteModal, CompareModal } (Obsidian's classes, passed in so this file stays
//   Node-testable)
// General commands only: Open Home, the old Scratch ones, Self-test, Sorting check, the Undo ones (last sort, put-away,
// screenshot choice, task), and the Behind the scenes ones. Every
// engine command asks the switch first (plugin.engineGate), because Obsidian cannot remove a command at run time.
// No meeting, project, Answer Bank or call-recording command exists here.
const SORT_LABEL = 'Sort this note?';
const SHOT_CHOICE_LABEL = 'Screenshot'; // the undo step title of a "New screenshot" card button (home-shot-action.ts)
const { findPeople } = require('../../../bolts/src/file-screenshot-notes/file-screenshot-notes.ts');
const { getLinkFetchers } = require('./link-fetchers.js');
const { getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');
const { getNameGuess } = require('../../../bolts/src/guess-note-name/guess-note-name.ts');
const { getTitleGuess } = require('../../../bolts/src/make-notes-from-kind/make-notes-from-kind.ts');
const SHOT_CARD_TYPE = 'shot'; // the card type of the New screenshot card (shuttle/src/maps/shots-map.ts)
const NEXT_TASK_CARD_TYPE = 'handme'; // the card type of the Next task card (shuttle/src/maps/tasks-map.ts)
const { LOOM_CONV_PERSONAL } = require('../../../shuttle/src/home/vault-conventions-personal.ts');
const { getConvWithClips } = require('../../../shuttle/src/home/clips-conv.ts');
const { openScratchPage } = require('../../../tapestry/src/views/scratch-page-open.ts');
const { registerCardNoteUndo } = require('./card-note-command.js');
const { TASK_UNDO_LABEL } = require('../../../shuttle/src/actions/task-done.ts'); // the undo step of Done on a task
const { checkWhSortingRun } = require('../../../shuttle/src/home/sorting-check-run.ts');
const { checkWhSortingModalOf } = require('../../../tapestry/src/windows/sorting-check-view.ts');
const { createHintNote } = require('../../../shuttle/src/home/hint-note-files.ts');
const { startSources } = require('./sources.js');
const { makeShotReviewModalOf } = require('../../../tapestry/src/windows/show-screenshot-review-window.ts');
const { registerSortCommand } = require('./sort-waiting-screenshots-command.js');
const { registerReviewCard } = require('./review-card-wiring.js');
const { makeRunningGuard } = require('../../../bolts/src/inbox-record/running-guard.ts');
const { makeTagBackfillModalOf } = require('../../../tapestry/src/windows/tag-backfill-view.ts');
const { getCleanTagRules, getTagRulesOf } = require('../../../shuttle/src/home/tag-backfill.ts');

const { getCleanTopics } = require('../../../shuttle/src/home/topic-tags.ts');
const { getAiWords } = require('../../../shuttle/src/view-models/ai-words.ts');
const { recordCommands, registerLoomPanel } = require('./loom-panel-wiring.js');
const { startTodoFiling } = require('./todo-filing-wiring.js');
const { startProjectIdea } = require('./project-idea-wiring.js');
const { startStartCard } = require('./start-card-wiring.js');
const { startTutorials } = require('./tutorials-wiring.js');
const { makeTopicSuggester } = require('../../../shuttle/src/home/topic-intake.ts');
const {
  getProposedTopics,
  makeTopicRows,
  writeApprovedTags
} = require('../../../shuttle/src/home/tag-backfill-run.ts');

/** The approved topic list, from the plugin's settings (empty until the user approves one). @param {any} plugin */
const getTopicList = (plugin) => getCleanTopics(plugin.settings.topics);

/** A typed tag the user asked to add to the topic list. @param {any} plugin @param {string} tag */
function addTopicToList(plugin, tag) {
  Object.assign(plugin.settings, { topics: getCleanTopics([...getTopicList(plugin), tag]) });
  return plugin.saveSettings();
}

/**
 * "Tag notes by topic": step 1 shows the topic list (the saved one, or a proposal made by reading every note with the
 * local model); the user edits and approves it, which saves it to plugin.settings.topics. Step 2 gives each note that
 * needs one 1-2 topics from that list only (and a type tag from the folder rules for a note with no tag); nothing is
 * written until the user approves a note. The folder rules live in plugin.settings.tagRules.
 * @param {any} plugin @param {any} deps
 */
function openTagBackfill(plugin, deps) {
  const TagModal = deps.TagBackfillModal || makeTagBackfillModalOf(deps.Modal);
  const getRules = () => getTagRulesOf(plugin.settings);
  let round = 0;
  // a newer round (search, Look again) makes an older one still answering stop touching the window
  const modal = new TagModal(plugin.app, {
    get rules() {
      return getRules();
    },
    get topics() {
      return getTopicList(plugin);
    },
    /** the window's service words, by the AI choice now (read when the window draws a line) */
    get words() {
      return getAiWords(plugin.getAi ? plugin.getAi().get().choice : 'local');
    },
    approve: async (path, tags) => {
      try {
        return await writeApprovedTags(plugin.app, path, tags);
      } catch (error) {
        console.warn('Loom Personal: could not write tags', error);
        return false;
      }
    },
    openNote: (path) => {
      const file = plugin.app.vault.getAbstractFileByPath(path);
      if (file) plugin.app.workspace.getLeaf(false).openFile(file);
    },
    saveRules: (edited) => {
      Object.assign(plugin.settings, { tagRules: getCleanTagRules(edited) });
      return plugin.saveSettings();
    },
    saveTopics: (list) => {
      Object.assign(plugin.settings, { topics: getCleanTopics(list) });
      return plugin.saveSettings();
    },
    findTopics: () => findTopics(),
    assign: () => assign()
  });
  const { findTopics, assign } = makeBackfillRuns(
    { plugin, deps, modal },
    { nextRound: () => ++round, getRound: () => round }
  );
  modal.open();
  const saved = getTopicList(plugin);
  modal.showTopics(saved);
  return saved.length ? Promise.resolve() : findTopics();
}

/** The two things the topic window asks for: findTopics (step 1's proposal) and assign (step 2's rows). */
function makeBackfillRuns(context, rounds) {
  const { plugin, deps, modal } = context;
  const { nextRound, getRound } = rounds;
  const getRules = () => getTagRulesOf(plugin.settings);
  const findTopics = async () => {
    const mine = nextRound();
    const isCurrent = () => mine === getRound();
    modal.markReading();
    try {
      const found = await getProposedTopics(plugin.app, {
        rules: getRules(),
        folders: getFoldersOf(plugin.settings),
        askModel: deps.askModel,
        onProgress: (done, total) => isCurrent() && modal.setProgress(done, total)
      });
      if (!isCurrent()) return;
      modal.setTopics(found.topics);
      if (found.isOllamaDown) modal.markTopicsDown();
    } catch (error) {
      console.warn('Loom Personal: could not look for topics', error);
      new deps.Notice('Tag notes by topic: ' + error.message);
      if (isCurrent()) modal.markTopicsDown();
    }
  };
  const assign = async () => {
    const mine = nextRound();
    const isCurrent = () => mine === getRound();
    modal.showLoading();
    try {
      await makeTopicRows(plugin.app, {
        topics: getTopicList(plugin),
        rules: getRules(),
        folders: getFoldersOf(plugin.settings),
        askModel: deps.askModel,
        onRows: (rows) => isCurrent() && modal.setRows(rows),
        onRow: (row) => isCurrent() && modal.touch(row),
        onDown: () => isCurrent() && modal.markDown()
      });
    } catch (error) {
      console.warn('Loom Personal: could not look for notes to tag', error);
      new deps.Notice('Tag notes by topic: ' + error.message);
    }
    if (isCurrent()) modal.markDone();
  };
  return { findTopics, assign };
}

/**
 * The Home box's "park" saves the text at once; this only suggests topics for it AFTER, from the approved list, to show
 * as chips the user may tap (a tap writes the tag, ignoring them costs nothing). It never opens a window and never
 * throws: no list, no model, a slow or failed answer is no chips. Set on the plugin as plugin.suggestParkTopics.
 * @param {any} plugin @param {any} deps
 */
function makeParkTopicSuggester(plugin, deps) {
  return async (text) => {
    if (!getTopicList(plugin).length || !deps.askModel) return [];
    const suggest = makeTopicSuggester({ askModel: deps.askModel, getTopics: () => getTopicList(plugin) });
    return suggest('Captured note', text);
  };
}

/** @param {any} plugin @param {any} deps */
function openSortingCheck(plugin, deps) {
  const SortingCheckModal = checkWhSortingModalOf(deps.Modal);
  const open = (path) => {
    const file = plugin.app.vault.getAbstractFileByPath(path);
    if (file) plugin.app.workspace.getLeaf(false).openFile(file);
  };
  return checkWhSortingRun(plugin.app, Date.now(), getConvWithClips(LOOM_CONV_PERSONAL, plugin)).then((groups) =>
    new SortingCheckModal(plugin.app, groups, open).open()
  );
}

/** @param {any} plugin @param {any} deps */
function registerPersonalCommands(plugin, deps) {
  const { Notice } = deps;
  recordCommands(plugin); // (first, so the Loom panel lists every command below)
  plugin.addCommand({ id: 'open-home', name: 'Open Home', callback: () => plugin.openHome() });
  plugin.addCommand({
    id: 'self-test',
    name: 'Self-test (writes a log in the plugin folder)',
    callback: () => plugin.selfTest()
  });
  plugin.addCommand({
    id: 'sorting-check',
    name: 'Sorting check',
    callback: () => openSortingCheck(plugin, deps).catch((error) => new Notice('Sorting check: ' + error.message))
  });
  plugin.addCommand({
    id: 'undo-sort',
    name: 'Undo last sort',
    callback: async () => {
      const result = plugin.home ? await plugin.home.undoLast(SORT_LABEL) : { done: false };
      new Notice(result.done ? 'Put the note back.' : result.error || 'Nothing to undo.');
    }
  });
  plugin.addCommand({
    id: 'undo-put-away',
    name: 'Undo last put-away',
    callback: async () => {
      const result = await plugin.undoPutAway();
      new Notice(result.done ? 'Brought the card back.' : result.error || 'Nothing to undo.');
    }
  });
  plugin.addCommand({
    id: 'undo-screenshot-choice',
    name: 'Undo last screenshot choice',
    callback: async () => {
      const result = plugin.home ? await plugin.home.undoLast(SHOT_CHOICE_LABEL) : { done: false };
      new Notice(result.done ? 'Put the screenshot back.' : result.error || 'Nothing to undo.');
      if (result.done) await plugin.showFreshHomes(SHOT_CARD_TYPE);
    }
  });
  plugin.addCommand({
    id: 'undo-task',
    name: 'Undo last task',
    callback: async () => {
      const result = plugin.home ? await plugin.home.undoLast(TASK_UNDO_LABEL) : { done: false };
      new Notice(result.done ? 'Put the task back.' : result.error || 'Nothing to undo.');
      if (result.done) await plugin.showFreshHomes(NEXT_TASK_CARD_TYPE);
    }
  });
  registerCardNoteUndo(plugin, Notice);
  plugin.addCommand({
    id: 'tag-notes-by-topic',
    name: 'Tag notes by topic',
    callback: () => openTagBackfill(plugin, deps)
  });
  Object.assign(plugin, { suggestParkTopics: makeParkTopicSuggester(plugin, deps) });
  registerScratchCommands(plugin, deps);
  registerShotCommands(plugin, deps);
  startSources(plugin, deps); // (sets plugin.sources, and plugin.youtube and plugin.calendar)
  // (youtube: PC and phone alike; null only without Platform)
  registerEngineCommands(plugin, deps);
}

/** Scratch (S13, one way in): the "New Scratch note" command, the left glyph and "Bullets (into Scratch)" all open the
 * Scratch page with the cursor line focused; no note is made. The page itself (its view, its own command and ribbon
 * button, the link and the 14-day rest) is the plugin Loom-Pages. Existing notes in Scratch\ are never touched.
 * @param {any} plugin @param {any} deps */
function registerScratchCommands(plugin, deps) {
  const openPage = () => openScratchPage(plugin);
  // (an empty Home card's button: a new event, person, task or project note, opened)
  Object.assign(plugin, {
    makeHintNote: (kind) => createHintNote(plugin.app, kind, { folders: getFoldersOf(plugin.settings) })
  });

  startTodoFiling(plugin, deps); // (PC only: a Todo that belongs to a project is filed into its note)
  startProjectIdea(plugin); // (every device: Yes on a "Make a project" card; only the PC makes the proposals)
  startStartCard(plugin); // (every device: the start card's buttons and the command "Show the start card")
  startTutorials(plugin); // (every device: the six tutorial projects, made on the first run, ticking themselves)
  plugin.addCommand({ id: 'new-scratch-note', name: 'New Scratch note', callback: openPage });
  plugin.addCommand({ id: 'open-bullets', name: 'Bullets (into Scratch)', callback: openPage });
}

const SHOT_JOB_MS = 30000; // while Obsidian is open, phone or PC, look for new phone screenshots every 30 seconds

/** What "Bring in screenshots now" says when it ends, plus a line each for blank and trashed ones (no number). */
function getBringInNotice(result) {
  let mainLine = 'No new screenshots.';
  if (result.isPaused) mainLine = 'Paused. The rest of your screenshots are still waiting.';
  else if (result.filed.length) mainLine = 'Brought in your screenshots.';
  const lines = [mainLine];
  if (result.blank) lines.push('Set aside blank screenshots.');
  if (result.trashed) lines.push('Moved screenshots to the trash folder.');
  return lines.join('\n');
}

/** Undo: removes the file handed to the note engine if it is still in its inbox; never fails the undo. */
async function takeBackFromEngine(engineHandOver, file) {
  if (!engineHandOver) return;
  try {
    await engineHandOver.takeBack(file);
  } catch (error) {
    console.warn('Loom Personal: could not take the engine file back', error);
  }
}

/**
 * What the review window's name field is fed with for one shot (an event's title, a person's name, a project's name):
 * the rules' guess, the local model's guess (desktop only, from the cleaned text, so only with a model) and the People
 * notes a name matches (through the vault adapter; deps.shots.findPeople stands in for it in tests).
 * @param {any} plugin @param {any} deps @param {{ body: string }} shot
 */
function getNameHelpers(plugin, deps, shot) {
  const { shots, askModel } = deps;
  const lookUp = shots.findPeople || findPeople;
  const helpers = { titleGuess: (kind) => getTitleGuess(kind, shot.body) };
  if (askModel) helpers.nameGuess = (kind) => getNameGuess({ kind, text: shot.body }, askModel);
  helpers.findPeople = (name) => lookUp(plugin.app.vault.adapter, name, getFoldersOf(plugin.settings));
  return helpers;
}

/** The review step: opens the review window for one shot (with the kinds and the guess) and returns its answer. */
function makeShotAsker(plugin, deps) {
  const ShotReviewModal = deps.ShotReviewModal || makeShotReviewModalOf(deps.Modal);
  const suggestTopics = makeTopicSuggester({ askModel: deps.askModel, getTopics: () => getTopicList(plugin) });
  return (shot, garble, place) =>
    new Promise((resolve) => {
      // the topic guess runs beside the kind guess; with no approved list there is none and nothing changes
      const topics = getTopicList(plugin);
      const topicGuess = topics.length ? suggestTopics('Screenshot', shot.body) : undefined;
      const addTopic = (tag) => addTopicToList(plugin, tag);
      const job = {
        shot,
        garble,
        place,
        guess: place.guess,
        kinds: deps.shots.SHOT_KINDS,
        topics,
        topicGuess,
        addTopic,
        ...getNameHelpers(plugin, deps, shot)
      };
      new ShotReviewModal(plugin.app, job, resolve).open();
    });
}

/**
 * The phone's screenshots: a job (on load, then every 30 s) that only COUNTS what waits (no notice), and two commands.
 * Nothing is filed until the user has looked at it: "Bring in screenshots now" opens the review window for each one
 * (fix typos, File it or Skip for now). All through the vault adapter so they work on a phone.
 * deps.shots = { countPendingShots, bringInShots, undoLastFiling, ... } (the file-screenshot-notes bolt, passed in);
 * deps.engineHandOver = { send, takeBack } of the hand-notes-to-engine bolt (writes Inbox/Raw, which the note engine
 * reads; desktop only; none: nothing is handed to the engine).
 * deps.askModel = the local model's chatJson (desktop only; none means no kind guesses, filing is unchanged).
 * deps.ShotReviewModal = the review window class (default: Tapestry's show-screenshot-review-window, on deps.Modal).
 * @param {any} plugin @param {any} deps
 */
function registerShotCommands(plugin, deps) {
  const { Notice, shots } = deps;
  if (!shots) return;
  const askUser = makeShotAsker(plugin, deps);
  // one guard for everything that files an intake: Bring in and the Sort page never run together
  const guard = deps.intakeGuard || makeRunningGuard();
  const bringIn = async () => {
    try {
      const run = await guard.run(() =>
        shots.bringInShots(plugin.app.vault.adapter, undefined, {
          review: askUser,
          guesser: deps.askModel ? shots.makeKindGuesser(deps.askModel) : undefined,
          handOver: deps.engineHandOver,
          linkFetchers: getLinkFetchers(deps),
          folders: getFoldersOf(plugin.settings)
        })
      );
      if (run.ran) new Notice(getBringInNotice(run.result));
    } catch (error) {
      console.warn('Loom Personal: could not bring in screenshots', error);
      new Notice('Could not bring in screenshots: ' + error.message);
    }
  };
  /** The job: count what waits. It never files, never opens a window and never pops a notice up: Home speaks when it is
   * opened (the design laws: nothing greets on startup). */
  const lookForNew = async () => {
    if (guard.isRunning()) return 0;
    try {
      const waiting = await shots.countPendingShots(plugin.app.vault.adapter);
      Object.assign(plugin, { shotsWaiting: waiting }); // (the Loom panel's dot)
      await plugin.review.refresh(); // (the Home review card looks again, same job)
      return waiting;
    } catch (error) {
      console.warn('Loom Personal: could not look for screenshots', error);
      return 0;
    }
  };
  const moveNoteToTrash = async (path) => {
    const file = plugin.app.vault.getAbstractFileByPath(path);
    if (file) await plugin.app.fileManager.trashFile(file);
  };
  plugin.addCommand({ id: 'bring-in-screenshots', name: 'Bring in screenshots now', callback: () => bringIn() });
  registerSortCommand(plugin, { ...deps, intakeGuard: guard });
  registerReviewCard(plugin, deps, { guard }); // (the Home review card, same inbox, same guard)
  plugin.addCommand({
    id: 'undo-screenshot',
    name: 'Undo last screenshot',
    callback: async () => {
      const result = await shots.undoLastFiling(plugin.app.vault.adapter, moveNoteToTrash);
      if (result.engineFile) await takeBackFromEngine(deps.engineHandOver, result.engineFile);
      new Notice(result.isDone ? 'Took the screenshot back.' : result.error || 'Nothing to undo.');
    }
  });
  plugin.app.workspace.onLayoutReady(() => lookForNew());
  plugin.registerInterval(globalThis.setInterval(() => lookForNew(), SHOT_JOB_MS));
}

/** Behind the scenes: every command asks the filing switch first; they run on a phone too.
 * @param {any} plugin @param {any} deps */
function registerEngineCommands(plugin, deps) {
  const { AddNoteModal, CompareModal } = deps;
  const getGated = (callback) => () => {
    if (plugin.engineGate()) callback();
  };
  const addGated = (commandId, name, run) => plugin.addCommand({ id: commandId, name, callback: getGated(run) });
  addGated('engine-search', 'Search your notes', () => plugin.openEngineSearch());
  addGated('add-note', 'Add a quick note', () => new AddNoteModal(plugin.app, plugin).open());
  addGated('engine-board', 'Open Behind the scenes', () => plugin.openBoard());
  addGated('file-now', 'File what is waiting now', () => plugin.job('process'));
  addGated('preview', 'Preview what would be filed', () => plugin.job('preview'));
  addGated('compare', 'Compare two phrases', () => new CompareModal(plugin.app, plugin).open());
  addGated('check-setup', 'Check the setup', () => plugin.job('doctor'));
  registerLoomPanel(plugin); // (last: the panel lists every command registered above)
}

if (typeof module !== 'undefined') module.exports = { registerPersonalCommands };
