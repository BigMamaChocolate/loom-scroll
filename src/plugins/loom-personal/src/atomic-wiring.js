// caps: notes-read, notes-write, local-model
'use strict';
// Loom Personal files notes itself: the wiring of the atomic filing bolts (index, filer, maintenance, search) onto the
// plugin, on any device, on the AI the person chose. It replaces the Python note engine's start, check-in, status bar
// item and jobs. plugin.js applies these methods to the plugin class (applyAtomicMethods).
//   Settings: this.settings.filing (folders, tuning); the switch: the Behind the scenes part AND the AI not Off.
//   Filing: one run at a time, never in the foreground, nothing pops up. A run happens on load, when a file in the
//   inbox is created or changed, and every 30 s while Obsidian is open. A filed inbox note goes to Obsidian's trash.
//   The board (Behind the scenes > What is happening) reads getAtomicBoard(); paint() redraws it while it is on screen.
// Tested in Node: test/atomic-wiring.test.js.
const { createAtomicIndex } = require('../../../bolts/src/atomic-index/atomic-index.ts');
const { createFiler } = require('../../../bolts/src/atomic-filer/run-filer.ts');
const { createTimeoutCount } = require('../../../bolts/src/atomic-filer/count-timeouts.ts');
const { scanInbox } = require('../../../bolts/src/atomic-filer/inbox-scan.ts');
const { FILING_WAITS_WORDS } = require('../../../bolts/src/atomic-filer/off-words.ts');
const { checkNoteLinks } = require('../../../bolts/src/atomic-maintenance/lint-links.ts');
const { rebuildIndex } = require('../../../bolts/src/atomic-maintenance/rebuild-index.ts');
const { checkSetup } = require('../../../bolts/src/atomic-maintenance/check-setup.ts');
const { getTuningDefaults } = require('../../../bolts/src/atomic-maintenance/tuning-settings.ts');
const {
  getTuningRows,
  saveTuningRows,
  getBoardView,
  MAINTENANCE_BUTTONS
} = require('../../../shuttle/src/view-models/atomic-board.ts');
const { getWhCleanFiling } = require('../../../shuttle/src/look/look.ts');
const { getCleanPark } = require('../../../shuttle/src/home/park-note.ts');
const { getVaultPath } = require('../../../shuttle/src/home/vault-path.ts');
const { getWhNotify } = require('../../../tapestry/src/settings/notices.ts');
const { WH_EN_JOBS } = require('../../../tapestry/src/settings/engine-board.ts');
const { getIsEngineAllowed } = require('./ai-wiring.js');
const { makeAtomicDoor } = require('./atomic-door.js');

const FILING_INTERVAL_MS = 30000; // while Obsidian is open
const FILING_DEBOUNCE_MS = 2000; // a burst of changes in the inbox is one run
// only when the Ollama setting names no embedder; any embed that throws means words
const DEFAULT_EMBED_MODEL = 'bge-m3';
const SETTLE_SECONDS = 300; // a typed .md is left alone until it has been quiet this long
const RECENT_FILES = 10;
const FRESH_WAIT_WORDS = 'Notes changed in the last 5 minutes are filed after that.';
const DEVICE_KEY = 'loom-filing-device';
const ID_RADIX = 36;
const ID_SKIP = 2; // "0." of a random number in text
const ID_LENGTH = 6;

/** @returns {string} a short id of this device, kept in local storage (never synced), for the inbox claim names */
function getDeviceIdOf(app) {
  try {
    const saved = app.loadLocalStorage && app.loadLocalStorage(DEVICE_KEY);
    if (typeof saved === 'string' && saved) return saved;
    const made =
      Math.random()
        .toString(ID_RADIX)
        .slice(ID_SKIP, ID_SKIP + ID_LENGTH) || 'device';
    if (app.saveLocalStorage) app.saveLocalStorage(DEVICE_KEY, made);
    return made;
  } catch (error) {
    return 'device';
  }
}

/** @returns {string} the file's name without its folder and extension */
function getTitleOf(name) {
  return String(name || '')
    .replace(/^.*\//, '')
    .replace(/\.[^.]+$/, '');
}

/** Accessors: the engine-shaped door, the old "answering" flag and the board's state. Copied as they are. */
function getAtomicAccessors() {
  return {
    get engine() {
      if (!this.atomicDoor) this.atomicDoor = makeAtomicDoor(this);
      return this.atomicDoor;
    },
    // the old engine's "answering" flag, kept for the settings rows: filing is ready whenever it is on
    get status() {
      return this.engineOn() ? { ok: true } : null;
    },
    get atomic() {
      if (!this.atomicState) this.atomicState = { run: null, waiting: [], recent: [], log: [] };
      return this.atomicState;
    }
  };
}

/** The saved folders and tuning, and what the filer and the checks read from them. */
function getSettingsMethods() {
  return {
    /** @this {any} */
    getFilingFolders() {
      const { inboxFolder, notesFolder, sourcesFolder } = getWhCleanFiling((this.settings || {}).filing);
      return {
        inboxFolder: getVaultPath(inboxFolder),
        notesFolder: getVaultPath(notesFolder),
        sourcesFolder: getVaultPath(sourcesFolder)
      };
    },
    /** @this {any} the Tuning page's values, saved ones over the defaults, flat as the bolts read them */
    getTuningValues() {
      return { ...getTuningDefaults(), ...getWhCleanFiling((this.settings || {}).filing).tuning };
    },
    /** @this {any} what the filer and the checks read */
    getFilingSettings() {
      const { inboxFolder, notesFolder, sourcesFolder } = this.getFilingFolders();
      return {
        ...this.getTuningValues(),
        inboxFolders: [inboxFolder],
        // parked thoughts: filed too
        parkFolder: getVaultPath(getCleanPark(this.settings && this.settings.park).folder),
        notesFolder,
        sourcesFolder,
        mdSettleSeconds: SETTLE_SECONDS
      };
    },
    /** @this {any} saves folders; the index is made again when the notes folder changed */
    async saveFiling(patch) {
      const merged = { ...getWhCleanFiling(this.settings.filing), ...patch };
      this.settings.filing = getWhCleanFiling(merged);
      await this.saveSettings();
      this.scheduleFiling();
    },
    /** @this {any} */
    getTuningRows() {
      return getTuningRows(getWhCleanFiling(this.settings.filing).tuning);
    },
    /** @this {any} @returns {Promise<{ errors: object }>} */
    async saveTuning(input) {
      const current = getWhCleanFiling(this.settings.filing);
      const result = saveTuningRows(current.tuning, input);
      this.settings.filing = getWhCleanFiling({ ...current, tuning: result.settings });
      await this.saveSettings();
      return { errors: result.errors };
    }
  };
}

/** The switch, the commands' gate, the vault and the AI's two calls. */
function getSwitchMethods() {
  return {
    engineOn() {
      return !!this.features.isOn('engine') && getIsEngineAllowed(this.getAi());
    },

    engineGate() {
      if (this.engineOn()) return true;
      const isAiOff = !getIsEngineAllowed(this.getAi());
      this.tellPerson(isAiOff ? FILING_WAITS_WORDS : 'Behind the scenes is off');
      return false;
    },
    /** @this {any} the one place a notice is made, so a test can watch it */
    tellPerson(text) {
      (this.notifyUser || getWhNotify)(text);
    },
    /** @this {any} */
    vaultPath() {
      const adapter = this.app.vault.adapter;
      return adapter && typeof adapter.getBasePath === 'function' ? adapter.getBasePath() : '';
    },
    withVault(body) {
      return { vault_path: this.vaultPath(), ...body };
    },
    /** @this {any} one question to the chosen AI */
    askChat(request) {
      return this.ollama.chatJson(request);
    },
    /** @this {any} embeddings, where an embedder answers; a throw means words */
    askEmbed(texts) {
      return this.ollama.embed(texts);
    }
  };
}

/** The embedder the index is keyed by: the one the Ollama setting names. @param {any} plugin */
function getEmbedModelOf(plugin) {
  const config = plugin.ollama && plugin.ollama.config ? plugin.ollama.config() : null;
  return (config && config.embedModel) || DEFAULT_EMBED_MODEL;
}

/** The index, the filer, one run at a time, and what a run leaves on the board. */
function getRunMethods() {
  return {
    /** @this {any} the notes index of this vault, made on first use and again when the notes folder changed */
    getAtomicIndex() {
      const { notesFolder } = this.getFilingFolders();
      if (!this.atomicIndex || this.atomicIndexFolder !== notesFolder) {
        this.atomicIndex = this.makeAtomicIndex();
        this.atomicIndexFolder = notesFolder;
      }
      return this.atomicIndex;
    },
    /** @this {any} a fresh index over the notes folder (the cache sits in the plugin folder) */
    makeAtomicIndex() {
      return createAtomicIndex({
        adapter: this.app.vault.adapter,
        notesFolder: this.getFilingFolders().notesFolder,
        dir: `${this.manifest.dir}/atomic-index`,
        embed: (texts) => this.askEmbed(texts),
        model: getEmbedModelOf(this)
      });
    },
    /** @this {any} */
    makeFiler() {
      const { vault } = this.app;
      if (!this.filingTimeouts) this.filingTimeouts = createTimeoutCount(); // kept for as long as the plugin is loaded
      return createFiler({
        timeouts: this.filingTimeouts,
        adapter: vault.adapter,
        trash: (path) => vault.trash(vault.getAbstractFileByPath(path), false), // .trash: it can be taken back
        index: this.getAtomicIndex(),
        chatJson: (request) => this.askChat(request),
        embed: (texts) => this.askEmbed(texts),
        settings: this.getFilingSettings(),
        dir: `${this.manifest.dir}/atomic-filer`,
        deviceId: getDeviceIdOf(this.app),
        now: () => Date.now(),
        isOn: () => this.engineOn()
      });
    },
    /** @this {any} one run, or null while another is working; never opens anything or pops anything up */
    async runFiling(options = {}) {
      if (this.filingBusy) return null;
      this.filingBusy = true;
      let run;
      try {
        try {
          const filer = this.makeFiler();
          run = options.isDry ? await filer.preview() : await filer.run();
        } catch (error) {
          const message = (error && error.message) || String(error);
          run = { status: 'error', message, isDry: false, lines: [], files: [] };
        }
        this.keepRun(run);
      } finally {
        this.filingBusy = false; // always: a throw above must never stop every later run
      }
      await this.lookAtInbox();
      this.tellWhatWaits(run, options);
      this.paint();
      return run;
    }
  };
}

/** What a run leaves for the board, and a quiet look at what waits in the inbox. */
function getRunRecordMethods() {
  return {
    /** @this {any} remembers what a run did, for the board */
    keepRun(run) {
      const { atomic } = this;
      atomic.run = run;
      const filed = run.files.filter((file) => file.status === 'filed');
      for (const file of filed) atomic.recent.unshift({ name: getTitleOf(file.name), count: file.placements.length });
      atomic.recent.length = Math.min(atomic.recent.length, RECENT_FILES);
      if (run.status === 'off') atomic.log = [run.message];
      else if (run.lines.length || run.isDry) atomic.log = run.lines.length ? run.lines : ['Nothing would be filed.'];
      else if (run.status === 'error') atomic.log = [run.message];
    },
    /** @this {any} a hand run that filed nothing while notes wait (too fresh) says so; timer runs stay quiet */
    tellWhatWaits(run, options) {
      const isNothingFiled = run.status === 'done' && !run.isDry && run.files.length === 0;
      if (options.isHand && isNothingFiled && this.atomic.waiting.length) this.atomic.log = [FRESH_WAIT_WORDS];
    },
    /** @this {any} reads the names waiting in the inbox (a quiet look; nothing is claimed or changed) */
    async lookAtInbox() {
      try {
        const { inboxFolders, parkFolder } = this.getFilingSettings();
        const files = await scanInbox(this.app.vault.adapter, inboxFolders, {
          parkFolder,
          now: Date.now(),
          settleMs: 0,
          deviceId: getDeviceIdOf(this.app)
        });
        this.atomic.waiting = files.map((file) => file.name);
      } catch (error) {
        this.atomic.waiting = [];
      }
    }
  };
}

/** When a run happens: on load, on a change in the inbox, every 30 s. */
function getScheduleMethods() {
  return {
    /** @this {any} asks for a run soon: a burst of changes is one run; nothing while the switch is off */
    scheduleFiling() {
      if (!this.engineOn() || this.filingTimer || this.filingBusy) return;
      this.filingTimer = globalThis.setTimeout(() => {
        this.filingTimer = null;
        this.runFiling();
      }, FILING_DEBOUNCE_MS);
    },
    /** @this {any} on load, on a change in the inbox, and every 30 s */
    startFilingSchedule() {
      const { vault, workspace } = this.app;
      const isInbox = (file) => {
        const { inboxFolder } = this.getFilingFolders();
        return !!file && typeof file.path === 'string' && file.path.startsWith(inboxFolder + '/');
      };
      const onChange = (file) => {
        if (isInbox(file)) this.scheduleFiling();
      };
      workspace.onLayoutReady(() => {
        this.lookAtInbox().then(() => this.paint());
        this.scheduleFiling();
      });
      this.registerEvent(vault.on('create', onChange));
      this.registerEvent(vault.on('modify', onChange));
      this.registerInterval(globalThis.setInterval(() => this.scheduleFiling(), FILING_INTERVAL_MS));
    }
  };
}

/** The board's data and the buttons' jobs. */
function getBoardMethods() {
  return {
    /** @this {any} the board's data: the state of filing in plain words and lists */
    getAtomicBoard() {
      const isOn = this.engineOn();
      const { atomic } = this;
      const view = getBoardView({ isOn, run: atomic.run, waiting: atomic.waiting.length });
      return {
        isOn,
        headline: view.headline,
        lines: view.lines,
        waiting: [...atomic.waiting],
        recent: [...atomic.recent],
        log: atomic.log.filter(Boolean),
        buttons: MAINTENANCE_BUTTONS
      };
    },
    /** @this {any} the one-line state for self checks and tooltips */
    describe() {
      const board = this.getAtomicBoard();
      return { tone: board.isOn ? 'ok' : 'idle', short: board.isOn ? 'Filing' : 'Filing waits', long: board.headline };
    },
    /** @this {any} redraws the board while it is on screen */
    paint() {
      if (this.boardRedraw) this.boardRedraw();
    },
    /** @this {any} the buttons and commands of Behind the scenes; the answer shows on the board */
    async job(kind) {
      const notice = WH_EN_JOBS[kind];
      if (notice) this.tellPerson(notice);
      if (kind === 'process') return this.runFiling({ isHand: true });
      if (kind === 'preview') return this.runFiling({ isDry: true });
      try {
        this.atomic.log = await this.runMaintenance(kind);
      } catch (error) {
        this.atomic.log = [(error && error.message) || String(error)];
      }
      this.paint();
      return null;
    }
  };
}

/** Check the setup, Rebuild the index, Check links, Link notes that have none. */
function getMaintenanceMethods() {
  return {
    /** @this {any} @returns {Promise<string[]>} the report lines of a maintenance job */
    async runMaintenance(kind) {
      const adapter = this.app.vault.adapter;
      const settings = this.getFilingSettings();
      const index = this.getAtomicIndex();
      if (kind === 'doctor') {
        const report = await checkSetup({
          adapter,
          settings,
          index,
          embed: (texts) => this.askEmbed(texts),
          chatJson: (request) => this.askChat(request),
          isOn: () => this.engineOn()
        });
        return report.lines;
      }
      if (kind === 'reindex') {
        const dir = `${this.manifest.dir}/atomic-index`;
        const result = await rebuildIndex({ adapter, dir, makeIndex: () => this.makeAtomicIndex() });
        this.atomicIndex = result.index; // the new index replaces the old one
        return [`Rebuilt the index: ${result.size} notes (by ${result.scale}).`];
      }
      await index.sync();
      const knownFolders = [settings.sourcesFolder];
      const isFix = kind === 'lint_fix';
      const report = await checkNoteLinks({ adapter, notesFolder: settings.notesFolder, knownFolders, index, isFix });
      return report.lines;
    }
  };
}

/** @returns {object[]} the groups of methods and accessors the plugin takes on */
function getAtomicParts() {
  return [
    getAtomicAccessors(),
    getSettingsMethods(),
    getSwitchMethods(),
    getRunMethods(),
    getRunRecordMethods(),
    getScheduleMethods(),
    getBoardMethods(),
    getMaintenanceMethods()
  ];
}

/** Copies the methods (and the accessors) onto a plugin or its prototype. */
function applyAtomicMethods(target) {
  for (const part of getAtomicParts()) Object.defineProperties(target, Object.getOwnPropertyDescriptors(part));
  return target;
}

if (typeof module !== 'undefined') {
  module.exports = { applyAtomicMethods, getEmbedModelOf, FILING_INTERVAL_MS, FILING_DEBOUNCE_MS };
}
