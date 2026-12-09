// caps: notes-read, notes-write, hub-read
// Shuttle: Home's wiring (V1b), shared by every build: the thin Obsidian wrappers that hand the host what it needs, and
// the vault events that feed getWhHomeEvents. Which jobs, mappers and conventions run is the build's choice: it hands
// them in as `parts` (home-wire-personal.ts for Personal, home-wire-off.ts when the AI is Off).
// getWhHomeWireWith(parts, plugin, { now?, setTimer?, clearTimer? }) -> { channels, ready, load(), start(), settle(),
// stop(), touch(), startNewOpen(), putAway(cardId, how), moreTides(), tidesShown(paths), setDraft(draft | null),
// refreshTodos() (the Scratch page's open todos are read again, then the channels ask), undoLast(label?),
// askJob(jobId), getAskableJobOf(card), noteHashOf(path), outcomeOf(jobId), emptyHintOf(label) }
//   askJob(jobId): Ask now: emits "asked" for that one job, so only it reruns. getAskableJobOf(card) = the job id when
//   the card's job wakes on "asked", else '' (home-ask.ts).
//   load(): the quick half of start(): the findings stored on disk come into the store and the channels ask again, so
//   the page can show its stored cards at once; no job runs. One promise however often it is asked; start() reuses it.
//   Every job and model failure is written to the console as "Loom: ..." (the host's log). outcomeOf(jobId): how the
//   job's last run in this session ended, { isOk, at, error? } or undefined (the runner keeps it). emptyHintOf(label):
//   the words (and button) of an empty card: its usual ones, or, while a model job cannot reach Ollama on a PC, that
//   Ollama is not running (empty-hint-words.ts; a phone never says it: Ollama lives on the PC).
//   Note hashes: every note read through the wire's io keeps a content hash; a modify event whose text still has the
//   hash it was read with wakes nothing (unchanged = fresh). The note list carries it as meta.hash.
//   Note texts: the io keeps the text of each note it read (text-cache.ts, by path and mtime, shared by every job and
//   every edit), so a note is read from the vault once until it changes. A modify, rename or delete event, and the io's
//   own writes, let go of that path at once; a note whose mtime moved is read again.
//   parts = { conv, jobs, mappers, dealerJob?, draftJob?, accounts?, canMerge? } (no dealerJob while the AI is Off; a
//   draftJob only in the Draft window's build, setDraft is a no-op without it; accounts: Personal's tags as accounts,
//   home-accounts.ts; canMerge: Personal only, the One note or two? card offers Merge; Work Home removes no notes)
//   seenTags(): every tag the vault's notes have, A to Z (for the Tags table in Settings; note-tags.ts)
//   tideTopics(): every tag of the notes the tide scroll deals, A to Z (the phone's topic filter; tide-topics.ts)
//   plugin = the Obsidian plugin (app, manifest, settings, saveData, registerEvent, dealerDeck, coverUrl, coverFile,
//   resolveImage)
//   setDraft({ card, question } | null): the Draft window's unsaved answer for the draft job; touch() also re-runs the
//   dealer job
//   start(): migrates `away`, loads findings, listens to vault modify / rename / delete and metadata changes, runs the
//   jobs once (stored findings can be stale); `ready` is that same promise (undefined before start). settle() = run
//   the queued note events now. Each job runs once at a start: the day check after the start run only records today
//   and wakes the model jobs (events.startDay); a later day change wakes every job that wakes on it.
//   touch(): the day check, then a channel refresh, for when the view opens. putAway(cardId, how): later / keep / never
//   / done as a decision, except Later on a tide card (type forgotten), which goes to the back of the tide queue.
//   The scroll past today (channel tide; memory plugin.settings.tides, tides-memory.ts): moreTides() adds a tide and
//   refreshes the channels; tidesShown(paths) records the paths a tide drew and saves (no redraw: the order keeps
//   drawn cards in place). A new day starts a new tides day (count 0). The mappers' host: tideCount, tides,
//   shuffleSeed (one per open, open-session.ts), sessionDrawn (the paths this open drew), calendar.
//   startNewOpen(): the plugin's openHome() calls it when Home is opened anew (no Home tab; never on Back): a new
//   shuffle seed and nothing drawn. Redraws, touch()
//   and appended tides inside the open view keep the same open. Views open at once share the one session.
// Tested on a fake app in Node (test/home-wire.test.js). Plain requires, bundled as a local module like host.js.
const { getWhHost } = require('../host/host.ts');
const { getWhHomeEvents } = require('./home-events.ts');
const { makeStatusWatch, settleOnStatusChange } = require('./home-status-watch.ts');
const { makeUndoLast } = require('./home-undo-last.ts');
const { getWhHomeAway } = require('./home-away.ts');
const { getWhCardStamps } = require('./card-stamps.ts');
const { getNotePropertiesOf } = require('./note-properties-from-folder.ts');
const { HOME_WORDS } = require('../../../bolts/src/zones/zones.js');
const { createUndoLog } = require('../../../bolts/src/undo/undo.ts');
const { LOOM_MODEL_WORDS } = require('../../../bolts/src/model-words/model-words.js');
const { ktDay } = require('../../../bolts/src/text/text.ts');
const { loomHash } = require('../../../bolts/src/hash/hash.ts');
const { makeTextCache } = require('../../../bolts/src/text-cache/text-cache.ts');
const tidesMemory = require('./tides-memory.ts');
const { makeOpenSession } = require('./open-session.ts');
const { makeHomeAsk } = require('./home-ask.ts');
const { getEmptyHint } = require('./empty-hint-words.ts');
const { getConvWithClips } = require('./clips-conv.ts');
const { getCacheTags, getSeenTagsOf } = require('./note-tags.ts');
const { getTideTopics } = require('./tide-topics.ts');
const { getHostWithCalendar } = require('./calendar-host.ts');
const { makeDatedThoughtsKeeper } = require('./dated-thoughts.ts');

const TIDE_TYPE = 'forgotten';
const PICTURE_KINDS = ['forgotten', 'shot']; // (the findings whose cards carry pictures)
const PICTURE_JOB = 'picture-cache';
const TIDE_CHANNEL = 'tide';

/** The one chat door for the model jobs (json, release, the AI choice); none when no model or its AI is off. */
function getChatOf({ ollama }) {
  if (!ollama || (typeof ollama.isOff === 'function' && ollama.isOff())) return undefined;
  return {
    json: (req) => ollama.chatJson({ ...req, temperature: 0, maxTokens: 600 }),
    release: () => ollama.release(),
    choice: () => (typeof ollama.choice === 'function' ? ollama.choice() : 'local')
  };
}

/** The content hash of each note as last read, per plugin (a note read by a job or checked on a change event). */
const NOTE_HASHES = new WeakMap();
const getHashesOf = (plugin) => {
  if (!NOTE_HASHES.has(plugin)) NOTE_HASHES.set(plugin, new Map());
  return NOTE_HASHES.get(plugin);
};

/**
 * The text of each note read, per plugin: a note several jobs read, or that an edit elsewhere has them read again, is
 * read from the vault once. Kept by path and mtime; let go on modify, rename, delete and the io's own writes.
 */
const NOTE_TEXTS = new WeakMap();
const getTextsOf = (plugin) => {
  if (!NOTE_TEXTS.has(plugin)) NOTE_TEXTS.set(plugin, makeTextCache());
  return NOTE_TEXTS.get(plugin);
};

/**
 * A note's text and its hash: from the text cache while the file's mtime is the one the text was read at, else read
 * from the vault and kept. The hash of the text last read is kept for every note, hit or miss.
 * @param {any} plugin @param {any} file
 * @returns {Promise<{ text: string, hash: string }>}
 */
async function readNoteOf(plugin, file) {
  const texts = getTextsOf(plugin);
  const mtime = file.stat ? file.stat.mtime : undefined; // (no mtime to key by: always read)
  const held = mtime === undefined ? undefined : texts.get(file.path, mtime);
  if (held) {
    getHashesOf(plugin).set(file.path, held.hash);
    return held;
  }
  const text = await plugin.app.vault.cachedRead(file);
  const hash = loomHash(text);
  getHashesOf(plugin).set(file.path, hash);
  if (mtime !== undefined && typeof text === 'string') texts.set(file.path, { mtime, text, hash });
  return { text, hash };
}

/** @param {any} plugin @param {any} file */
function getNoteMetaOf(plugin, file) {
  const found = plugin.app.metadataCache?.getFileCache?.(file) ?? null;
  return {
    path: file.path,
    basename: file.basename,
    mtime: file.stat ? file.stat.mtime : 0,
    ctime: file.stat ? file.stat.ctime : 0,
    hash: getHashesOf(plugin).get(file.path), // (undefined until the note has been read: then only mtime judges)
    tags: found ? getCacheTags(found) : [], // (front matter and inline, lower case, no #: the AI-Off tag cards)
    fm: getNotePropertiesOf(file, found && found.frontmatter, plugin.settings)
  };
}

/** @param {any} plugin */
function getNoteListOf(plugin) {
  return plugin.app.vault.getMarkdownFiles().map((file) => getNoteMetaOf(plugin, file));
}

/** The folder a path sits in is made first when it is not there (a new note may start a folder such as Events). */
async function makeFolderFor(vault, path) {
  const folder = path.slice(0, path.lastIndexOf('/'));
  if (folder && !vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);
}

/** @param {any} plugin */
function getIoOf(plugin) {
  const vault = plugin.app.vault;
  const texts = getTextsOf(plugin);
  return {
    list: async () => getNoteListOf(plugin),
    read: async (path) => {
      const file = vault.getAbstractFileByPath(path);
      return file ? (await readNoteOf(plugin, file)).text : '';
    },
    // (every change the io makes lets go of the text it held: the vault's own event may come late)
    write: async (path, text) => {
      const file = vault.getAbstractFileByPath(path);
      if (!file) throw new Error('Home does not create notes');
      await vault.process(file, () => text);
      texts.drop(path);
    },
    // (the command writer's write: vault.process sees the text as it is now; a note no longer `before` is left alone)
    replace: async (path, before, after) => {
      if (!vault.getAbstractFileByPath(path)) return false;
      let isDone = false;
      await vault.process(vault.getAbstractFileByPath(path), (now) => ((isDone = now === before) ? after : now));
      texts.drop(path);
      return isDone;
    },
    // (only the command writer calls these: a split or a Keep on a kinded screenshot makes notes, and one undo trashes
    // them; the folder is made first, since Events, People, Projects or Tasks may not be there yet)
    exists: async (path) => !!vault.getAbstractFileByPath(path),
    create: async (path, text) => {
      await makeFolderFor(vault, path);
      await vault.create(path, text);
      texts.drop(path);
    },
    trash: async (path) => {
      const file = vault.getAbstractFileByPath(path);
      if (file) await vault.trash(file, false);
      texts.drop(path);
    },
    // (a screenshot moved to Screenshots/Let go: the folder is made first; vault.rename asks nothing, the command
    // changes the note's picture link itself)
    move: async (source, target) => {
      await makeFolderFor(vault, target);
      await vault.rename(vault.getAbstractFileByPath(source), target);
      [source, target].forEach((path) => texts.drop(path));
    }
  };
}

/** True when the note's text is the one last read (a touch that changed nothing); the new hash is kept. */
function makeIsUnchanged(plugin) {
  return async (path) => {
    const file = plugin.app.vault.getAbstractFileByPath(path);
    if (!file) return false;
    const was = getHashesOf(plugin).get(path);
    const { hash } = await readNoteOf(plugin, file);
    return was !== undefined && was === hash;
  };
}

/**
 * @param {any} plugin
 * @param {{ shuffleSeed: string, getDrawn: () => string[] }} session this open's shuffle seed and drawn paths
 */
function getHostOf(plugin, session, parts) {
  return () => {
    const tides = tidesMemory.getCleanTides(plugin.settings.tides);
    return {
      canMerge: !!parts.canMerge, // (Personal only: the One note or two? card then offers Merge; Work removes no notes)
      lastOpen: plugin.app.workspace.getLastOpenFiles ? plugin.app.workspace.getLastOpenFiles() : [],
      seen: plugin.settings.seen,
      tideCount: tides.count,
      tides,
      shuffleSeed: session.shuffleSeed, // (made once per open, never saved: forgotten-map.ts shuffles with it)
      sessionDrawn: session.getDrawn(), // (what this open drew: the only cards pinned at the front)
      isPhone: !!plugin.isPhone,
      openTodos: plugin.openTodos || [], // (the Scratch page's open Todo thoughts: dated-thoughts.ts; the Todos card)
      looseTodos: plugin.looseTodos || [], // (every loose Todo: the project idea card checks its todos against them)
      projectIdea: plugin.settings.projectIdea ? plugin.settings.projectIdea.current : null, // (project-idea-setting)
      tagAccounts: plugin.settings.tagAccounts, // (the Tags table; absent in a build that has none)
      review: plugin.review ? plugin.review.getHost() : undefined, // (Personal's review card: the inbox's next thing)
      ...getNoteHostOf(plugin)
    };
  };
}

/**
 * The picture resolver of a plugin: the same function until a note changes or a file is renamed or deleted, so the
 * forgotten mapper can keep what it found for each finding (the next change makes a new resolver: every link is looked
 * up again).
 */
const RESOLVERS = new WeakMap();
const getResolverOf = (plugin) => {
  if (!RESOLVERS.has(plugin)) RESOLVERS.set(plugin, (link, from) => plugin.resolveImage(link, from));
  return RESOLVERS.get(plugin);
};

/** @param {any} plugin the note and picture lookups the mappers' host carries */
function getNoteHostOf(plugin) {
  return {
    noteMeta: (path) => {
      const file = plugin.app.vault.getAbstractFileByPath(path);
      return file ? getNoteMetaOf(plugin, file) : null;
    },
    noteTags: (path) => {
      const file = plugin.app.vault.getAbstractFileByPath(path);
      return file ? getCacheTags(plugin.app.metadataCache.getFileCache(file)) : [];
    },
    coverUrl: (note) => plugin.coverUrl(note),
    coverPath: (note) => plugin.coverFile(note)?.path ?? null,
    resolveImage: getResolverOf(plugin)
  };
}

/**
 * The tide memory over plugin.settings.tides (each step saved at once) and the wire's tide methods.
 * putLater(cardId) -> true when the card is a tide card (then it went to the back of the queue), else false.
 */
function makeTidesKeeper(plugin, channels, clock) {
  const { now, ensureJobs, session } = clock;
  // (read each time: the plugin loads or replaces its settings after the wire is made)
  const getSettings = () => plugin.settings;
  const save = async (next) => {
    const settings = getSettings();
    settings.tides = next;
    await plugin.saveData(settings);
  };
  const getCurrent = () => tidesMemory.getTidesForDay(getSettings().tides, ktDay(new Date(now())));
  async function startDay() {
    const was = tidesMemory.getCleanTides(getSettings().tides);
    const next = getCurrent();
    if (next.day !== was.day) await save(next);
  }
  async function addTide() {
    // (kept in memory only: the tide's shown notes are saved with it by markShown, one write per tide)
    getSettings().tides = tidesMemory.getTidesMore(getCurrent());
    await ensureJobs(); // (the tide's own jobs have run before the redraw)
    channels.refresh([]);
  }
  const markShown = (paths) => {
    session.addDrawn(paths); // (this open's drawn order; a path from an earlier open joins it too)
    return save(tidesMemory.getTidesShown(getCurrent(), paths, now()));
  };
  async function putLater(cardId) {
    const card = channels.get('tide').find((each) => each.id === cardId);
    if (!card || card.type !== TIDE_TYPE) return false;
    await save(tidesMemory.getTidesLater(getCurrent(), card.key, now()));
    channels.refresh([]);
    return true;
  }
  return { startDay, addTide, markShown, putLater };
}

/** putAway(cardId, how): Later on a tide card is tide memory; everything else is a decision (home-away.ts). */
function makePutAway(channels, tides, now) {
  return async function putAway(cardId, how) {
    if (how === 'later' && (await tides.putLater(cardId))) return { done: true, tide: true };
    const away = getWhHomeAway(how, now());
    return channels.command(cardId, away.actionId, away.ctx);
  };
}

/** @param {any} plugin @param {any} events the vault events feed the Loom through getWhHomeEvents */
function listen(plugin, events, dated) {
  const vault = plugin.app.vault;
  const texts = getTextsOf(plugin);
  const statusWatch = makeStatusWatch(plugin.app);
  // (the text a path held is let go the moment the event arrives, not when the burst settles)
  const listeners = [
    // (a new note, such as the one an empty card's button makes, redraws the feed even before anything is typed in it)
    vault.on('create', (file) => events.note('changed', file.path)),
    vault.on('modify', (file) => {
      texts.drop(file.path);
      // (the Scratch page changed: its dated thoughts are read again before the feed asks)
      if (file.path === dated.getPagePath()) dated.refresh().then(() => events.note('changed', file.path));
      else events.note('changed', file.path);
    }),
    vault.on('rename', (file, old) => {
      RESOLVERS.delete(plugin);
      texts.drop(file.path);
      texts.drop(old);
      events.note('renamed', file.path, old);
    }),
    vault.on('delete', (file) => {
      RESOLVERS.delete(plugin);
      texts.drop(file.path);
      events.note('deleted', file.path);
    }),
    plugin.app.metadataCache.on('changed', (file, text, cache) => {
      RESOLVERS.delete(plugin);
      events.note('changed', file.path);
      // (a status changed, a project closed: one decision, not typing, so the cards redraw now, not after 2 s of quiet)
      settleOnStatusChange(statusWatch, events, { path: file.path, cache });
    })
  ];
  for (const ref of listeners) plugin.registerEvent(ref);
}

/** The host the home wiring runs on: storage, jobs, conversions and the Dealer deck behind the hub. */
function getWhHomeHost({ parts, plugin, now, lastDraft, onFirstUse, pictures, session }) {
  const state = { get: () => plugin.settings, save: () => plugin.saveData(plugin.settings) };
  return getWhHost({
    manifestDir: plugin.manifest.dir,
    adapter: plugin.app.vault.adapter,
    io: getIoOf(plugin),
    state,
    undo: createUndoLog({ state }),
    now,
    chat: getChatOf(plugin),
    words: { recap: HOME_WORDS.recap, model: LOOM_MODEL_WORDS },
    conv: getConvWithClips(parts.conv, plugin),
    jobs: parts.jobs,
    mappers: parts.mappers,
    hostOf: getHostWithCalendar(getHostOf(plugin, session, parts), plugin),
    hub: {
      cards: () => {
        const deck = plugin.dealerDeck();
        return deck ? deck.eligible('any') : [];
      }
    },
    drafts: { last: lastDraft },
    pictures,
    stamps: getWhCardStamps().keep,
    // (tags as accounts, a build that has the Tags table only; the clock goes in with the host)
    accounts: parts.accounts && ((channel, cards, host) => parts.accounts(channel, cards, { ...host, now: now() })),
    onFirstUse,
    // (a job or the model that fails reaches the console, not nowhere: the runner, the waker and the model helper
    // write their lines here)
    log: (text) => console.warn('Loom:', text)
  });
}

/**
 * Jobs on demand: which rule jobs a set of channels needs (a job is needed when its kinds are read by one of the
 * channels' mappers). The scroll past today opens only when asked for, so its jobs wait for its first use.
 */
function makeJobsOnDemand(parts, getHost) {
  const runJob = (jobId) => getHost().loom.runJob(jobId);
  /** @type {Map<string, Promise<unknown>>} the run of each job started so far (one run each, shared by all waiters) */
  const runs = new Map();
  const used = new Set();
  let isStarted = false;
  const getKindsOf = (channels) => {
    const wanted = new Set(channels);
    return new Set(
      [].concat(...parts.mappers.filter((mapper) => wanted.has(mapper.channel)).map((mapper) => mapper.kinds))
    );
  };
  // (jobs run one after the other through the runner's queue, so starting them together keeps their order)
  function runFor(channels) {
    const kinds = getKindsOf(channels);
    const needed = parts.jobs.filter((job) => job.by !== 'model' && job.kinds.some((kind) => kinds.has(kind)));
    const fresh = needed.filter((job) => !runs.has(job.id));
    for (const job of fresh) runs.set(job.id, runJob(job.id));
    return Promise.all(needed.map((job) => runs.get(job.id))).then(() => fresh.length);
  }
  return {
    // (a model job runs on day-started or asked, never here)
    async start(offered) {
      isStarted = true;
      await runFor(offered.filter((channel) => channel !== TIDE_CHANNEL || used.has(channel)));
    },
    firstUse(channel) {
      used.add(channel);
      if (!isStarted) return;
      runFor([channel])
        .then((count) => (count ? getHost().channels.refresh([]) : undefined))
        .catch(() => {
          // a job that fails is logged by the runner; the channel keeps the cards it has
        });
    },
    // resolves once the rule jobs the channel reads have run (starting them if they have not)
    ensure: (channel) => runFor([channel])
  };
}

/**
 * The wire's start in two stages, each one promise however often it is asked. load(): the quick half, the findings
 * stored on disk come into the store and the channels ask again (a read before this would have cached cards made from
 * nothing). start(): load, then listen to the vault, run the jobs the channels need, the first day check (which gives
 * the model jobs their one run) and the tides, and a last refresh. getReady() is start's promise (undefined before
 * it is asked).
 */
function makeStarter({ parts, plugin, host, events, tides, demand, dated }) {
  /** @type {Promise<void> | undefined} */
  let loaded;
  /** @type {Promise<void> | undefined} */
  let ready;
  // (the model jobs wake on a day change and in no other way, so the start also gives them their one run)
  const modelJobIds = parts.jobs.filter((job) => job.by === 'model').map((job) => job.id);
  function load() {
    // (the Scratch page's dated thoughts are read first: the Next event card draws them)
    if (!loaded) loaded = dated.refresh().then(() => host.start().then(() => host.channels.refresh([])));
    return loaded;
  }
  function start() {
    if (ready) return ready;
    ready = (async () => {
      await load();
      listen(plugin, events, dated);
      await demand.start(host.channels.available());
      // (the rule jobs have just run, so this first day check only records today: a day-started now would run them
      // all again, and the tide's jobs it was meant to hold back)
      await events.startDay(modelJobIds);
      await tides.startDay();
      host.channels.refresh([]);
      // (the small copies of the pictures cards show, made ahead; not waited for)
      if (parts.jobs.some((job) => job.id === PICTURE_JOB))
        host.loom.runJob(PICTURE_JOB).catch(() => {
          // a job that fails is logged by the runner
        });
    })();
    return ready;
  }
  return { load, start, getReady: () => ready };
}

/** The words of an empty card. Ollama lives on the PC: a phone's refusal is "down" too, but says nothing about whether
 * the PC's Ollama is up, so a phone keeps the usual words (a cloud AI can chat, so its failures are real). */
const makeEmptyHintOf =
  (plugin, host, hintLabels: Record<string, string> = {}) =>
  (label: string) =>
    getEmptyHint(hintLabels[label] || label, plugin.isPhone && !plugin.canChat?.() ? undefined : host.loom.outcomeOf);

/** The wire's day and vault-event watcher (timers from the options in a test, else the real ones). */
function getEventsOf(host, plugin, opts) {
  const now = opts.now || (() => Date.now());
  return getWhHomeEvents({
    loom: host.loom,
    channels: host.channels,
    today: () => new Date(now()).toDateString(),
    setTimer: opts.setTimer || ((callback, millis) => setTimeout(callback, millis)),
    clearTimer: opts.clearTimer || ((handle) => clearTimeout(handle)),
    isUnchanged: makeIsUnchanged(plugin)
  });
}

/**
 * @param {{ conv: any, jobs: any[], mappers: any[], dealerJob: any, draftJob?: any }} parts
 * @param {any} plugin
 * @param {{ now?: () => number, setTimer?: (fn: () => void, ms: number) => any, clearTimer?: (handle: any) => void }}
 * [options]
 */
function getWhHomeWireWith(parts, plugin, options) {
  const opts = options || {};
  const now = opts.now || (() => Date.now());
  let lastDraft = null;
  const session = makeOpenSession(); // (this open's shuffle seed and drawn paths: memory only, open-session.ts)
  // (channels exists only after the host is made; the demand object is read lazily)
  const demand = makeJobsOnDemand(parts, () => host);
  // (the picture-cache job's port: the stored findings are read when the job runs, the host exists by then)
  const pictures =
    typeof plugin.picturePort === 'function' ? plugin.picturePort(() => host.store.byKind(PICTURE_KINDS)) : undefined;
  const host = getWhHomeHost({
    parts,
    plugin,
    now,
    lastDraft: () => lastDraft,
    onFirstUse: demand.firstUse,
    pictures,
    session
  });
  const events = getEventsOf(host, plugin, opts);
  const tides = makeTidesKeeper(plugin, host.channels, {
    now,
    ensureJobs: () => demand.ensure(TIDE_CHANNEL),
    session
  });
  const dated = makeDatedThoughtsKeeper(plugin);
  const starter = makeStarter({ parts, plugin, host, events, tides, demand, dated });

  async function touch() {
    await events.dayCheck();
    await tides.startDay();
    if (parts.dealerJob) await host.loom.runJob(parts.dealerJob.id); // (no Dealer while the AI is Off)
    host.channels.refresh([]);
  }

  // The Draft window hands over its unsaved answer (null once saved); the draft job turns it into a finding. A build
  // with no Draft window has no draft job and nothing to run.
  async function setDraft(draft) {
    lastDraft = draft || null;
    if (parts.draftJob) await host.loom.runJob(parts.draftJob.id);
  }

  return {
    ...makeHomeAsk(parts, host), // (askJob, getAskableJobOf)
    channels: host.channels,
    get ready() {
      return starter.getReady();
    },
    load: starter.load,
    start: starter.start,
    settle: events.settle,
    stop: events.cancel,
    touch,
    refreshTodos: () => dated.refresh().then(() => host.channels.refresh([])), // (a tick on the Todos card)
    startNewOpen: session.startNew,
    putAway: makePutAway(host.channels, tides, now),
    moreTides: tides.addTide,
    tidesShown: tides.markShown,
    setDraft,
    undoLast: makeUndoLast(host),
    noteHashOf: (path) => getHashesOf(plugin).get(path) || '',
    seenTags: () => getSeenTagsOf(plugin.app),
    tideTopics: () => getTideTopics(host.store.byKind(['forgotten']), plugin.settings.tagAccounts),
    outcomeOf: host.loom.outcomeOf,
    emptyHintOf: makeEmptyHintOf(plugin, host, parts.hintLabels)
  };
}

if (typeof module !== 'undefined') module.exports = { getWhHomeWireWith, getIoOf, getChatOf };
