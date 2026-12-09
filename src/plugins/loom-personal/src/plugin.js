// caps: notes-read, notes-write, local-model, engine, hub-read, hub-send, network
'use strict';
// Loom Personal (Personal vault, V4): Home, drawn from the same view files as Work Home, with the general pieces only
// (find / ask / park, since last look, open loops, thin notes, duplicates, figures, questions, contradictions, recap,
// quotes, people, learning, the Dealer card, Tucker sorting, search and filing of atomic notes (Behind the scenes),
// looks and settings).
// Source: dev\loom\plugins\loom-personal\src\plugin.js (wiring); the rest sits in dev\loom\bolts, shuttle and tapestry,
// listed in bolts.ts, and in the method files beside this one; `node build.js` bundles them.
// CSS is written with tp- and built as lp-, so every class name this file draws starts with "wh-" in the source and
// "lp-" in the bundle (build.js renameClasses).
// No meetings, projects, Answer Bank, call recording or Work intake here, and no seal splice: this is one open build.
// Never name view methods setState / getState / onResize (they are Obsidian's own). Home reads only through Loom's
// channels (home-wire-personal.ts).
const { Modal, Notice, Platform, Plugin, TFile, normalizePath } = require('obsidian');

// the kit names this file uses, one require each (lever L2)
const { AddNoteModal, CompareModal } = require('../../../tapestry/src/settings/engine-board.ts');
const { EngineSearchModal } = require('../../../tapestry/src/windows/engine-search.ts');
const {
  bringInShots,
  countPendingShots,
  undoLastFiling
} = require('../../../bolts/src/file-screenshot-notes/file-screenshot-notes.ts');
const { SHOT_KINDS, makeKindGuesser } = require('../../../bolts/src/guess-screenshot-kind/guess-screenshot-kind.ts');
const {
  readBatch,
  applyBatchAnswers
} = require('../../../bolts/src/sort-waiting-screenshots/sort-waiting-screenshots.ts');
const { makeEngineHandOverOf } = require('./engine-hand-over.js');
const { WH_MOCK } = require('../../../tapestry/src/home/home-model.ts');
const { getWhHomeShape } = require('../../../shuttle/src/home/home-shape.ts');
const { VIEW_HOME, WorkHomeView } = require('../../../tapestry/src/home/home-view.ts');
const { VIEW_LOOM_PANEL } = require('../../../tapestry/src/views/loom-panel-view.ts');
const { getWhNormalizeSettings, getWhUnknownKeys } = require('../../../shuttle/src/look/look.ts');
const { getWhNotify } = require('../../../tapestry/src/settings/notices.ts');
const kitIo = require('../../../bolts/src/obsidian-io/obsidian-io.ts');
const { getAiOf, getModelProperty, getAskModelOf, getAiMethods } = require('./ai-wiring.js');
const { applyAtomicMethods } = require('./atomic-wiring.js');
const { ShellFeatures } = require('../../../tapestry/src/pieces/shell-features.ts');
const { getWhRegisterParts, getWhEngineStep, getWhMigrateOld } = require('../../../shuttle/src/look/parts.ts');
const { PERSONAL_PARTS } = require('../../../shuttle/src/look/personal-parts.ts');
const { movePhoneInbox } = require('../../../bolts/src/phone-inbox/phone-inbox.ts');
const { makePageDrainTarget } = require('../../../shuttle/src/home/scratch-page-drain.ts');
const { WorkSettingTab } = require('../../../tapestry/src/settings/tabbed-settings-tab.ts');
const { registerPersonalCommands } = require('./commands.js');
const { mixInGroups } = require('./mix-in-groups.js');
const { getHomeBoxMethods } = require('./home-box-methods.js');
const { getImageMethods } = require('./image-methods.js');
const { getPictureCacheMethods } = require('./picture-cache-methods.js');
const { getDeviceMethods } = require('./device-methods.js');
const { getLaidBoardsMethods } = require('./laid-boards-methods.js');
const { getLabelMethods, getLabelTickMethods } = require('./label-methods.js');
const { getLoopAndDealerMethods } = require('./loop-and-dealer-methods.js');
const { getPersonalSelfTestMethods } = require('./self-test-checks.js');

const PHONE_DRAIN_MS = 300000; // the PC looks in _phone-inbox every five minutes
const LABEL_TICK_MS = 4000; // the optional card labels: one card per tick, while filing is on
const SETTINGS_TAB_DELAY_MS = 200; // Obsidian draws a plugin's tab a moment after settings open
const BUILD_TIME_CHARS = 16; // "2026-11-07T19:12" of the build time
const LP_BUILT_AT = '/*__BUILT_AT__*/'; // release.js: LOOM_BUILT_AT is pasted here ('' for a plain build)

/** A hit in another vault is handed to that vault's window. */
function openOtherVault(uri) {
  window.open(uri);
}

// True unless every Obsidian window (the main one and each pop-out) is hidden; no document at all counts as shown.
function isAnyWindowShown(app) {
  const docs = new Set();
  if (typeof document !== 'undefined') docs.add(document);
  const workspace = app && app.workspace;
  if (workspace && workspace.iterateAllLeaves)
    workspace.iterateAllLeaves((leaf) => {
      const holder = leaf && leaf.view && leaf.view.containerEl;
      const doc = holder && (holder.doc || holder.ownerDocument);
      if (doc) docs.add(doc);
    });
  if (!docs.size) return true;
  for (const doc of docs) if (!doc.hidden) return true;
  return false;
}

// The Home view, the settings tab and the engine board are Tapestry files (dev\loom\tapestry\src, listed in
// bolts.ts); this file is the plugin: it registers them and holds the data, the commands and the engine.
class LoomPersonal extends Plugin {
  // On a phone (Obsidian mobile) Local's Ollama is out of reach; filing and the cloud choices still work
  get isPhone() {
    return !!(Platform && Platform.isMobile);
  }

  // The settings tab draws the Clippings folder row (the clip-summary job is part of this build)
  get hasClippings() {
    return true;
  }

  async onload() {
    const saved = await this.loadData();
    this.ai = getAiOf(this.app, { hadLoomBefore: !!saved && Object.keys(saved).length > 0, isPhone: this.isPhone });
    // every known key is read by its cleaner in look-settings.ts WH_SETTINGS_KEYS (the one list; add new saved keys
    // there); a key it does not know is moved under `kept`, never dropped, and named once in the console's debug level
    this.settings = getWhNormalizeSettings(saved);
    await this.settleFirstLoad(saved); // the AI default and the start card's step: decided once, on a fresh vault
    this.loadLaidBoards(); // (the Home boards the last launch of this build laid out: before Home draws)
    const unknown = getWhUnknownKeys(saved);
    if (unknown.length)
      console.debug('Loom Personal: data.json keys kept under "kept" (not in WH_SETTINGS_KEYS):', unknown);
    this.features = getWhRegisterParts(
      new ShellFeatures(this.settings.parts, { persist: () => this.saveSettings(), changed: () => this.syncParts() }),
      PERSONAL_PARTS
    );
    this.registerHomeParts();
    this.startFilingSchedule(); // Behind the scenes: files on load, on a change and every 30 s (atomic-wiring.js)
    this.registerInterval(globalThis.setInterval(() => this.tickLabels(), LABEL_TICK_MS));
    this.registerWindowEvents();
    this.copyOldSettings();
    this.paint();
    // the PC moves what the phone parked into Scratch: on load, then on a
    // light interval
    if (!Platform.isMobile) {
      this.app.workspace.onLayoutReady(async () => {
        this.movePhoneParks();
      });
      this.registerInterval(window.setInterval(() => this.movePhoneParks(), PHONE_DRAIN_MS));
    }
  }

  // Where the PC drains _phone-inbox\ to: the Scratch page (each capture a stamped thought under the day it was
  // captured; S13).
  getPhoneDrainTarget() {
    return makePageDrainTarget(this);
  }

  // Desktop only: _phone-inbox\ (parked on the phone, carried by sync) into Scratch\ (see
  // getPhoneDrainTarget); the originals go to _phone-inbox\done\. Never deletes anything; a failure is one console
  // line.
  async movePhoneParks() {
    try {
      const adapter = this.app.vault.adapter;
      return await movePhoneInbox(adapter, this.getPhoneDrainTarget());
    } catch (error) {
      console.warn('Loom Personal: could not drain _phone-inbox', error);
      return null;
    }
  }

  registerHomeParts() {
    this.syncParts();
    this.registerView(VIEW_HOME, (leaf) => new WorkHomeView(leaf, this));
    // src/commands.js: every palette command (and the screenshot job); the outside folder is desktop only
    const shots = {
      bringInShots,
      readBatch,
      applyBatchAnswers,
      countPendingShots,
      undoLastFiling,
      makeKindGuesser,
      SHOT_KINDS
    };
    // filed notes also go to the vault's raw box (the Inbox folder, Inbox/Raw by default), which the filer reads
    // (every device; on while the AI is not Off, read at each use)
    const engineHandOver = makeEngineHandOverOf(this);
    // the guesses use the chosen AI whenever it can chat (Local on a PC; Anthropic or Other on a PC or a phone)
    const askModel = getAskModelOf(this, this.isPhone);
    registerPersonalCommands(this, {
      Notice,
      Modal,
      AddNoteModal,
      CompareModal,
      shots,
      Platform,
      askModel,
      engineHandOver
    });
    this.addRibbonIcon('home', 'Open Home', () => this.openHome());
    this.syncParts();
    this.settingTab = new WorkSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
  }

  registerWindowEvents() {
    // a window that was hidden for a while has had its timers slowed down; look at the inbox as soon as it is back
    this.registerDomEvent(document, 'visibilitychange', () => {
      if (!document.hidden) this.scheduleFiling();
    });
    // back in view: the labels catch up at once, not on the next 4 s beat (tickLabels keeps the engine rule)
    this.registerDomEvent(document, 'visibilitychange', () => {
      if (!document.hidden) this.tickLabels();
    });
    this.registerEvent(this.app.workspace.on('css-change', () => this.applyLookAll())); // Obsidian flipped light/dark
    // coming back to the Home tab re-reads the notes (not while the hero-first screen is still showing)
    this.registerEvent(
      this.app.workspace.on('active-leaf-change', (leaf) => {
        const value = leaf && leaf.view;
        if (value && value.refresh && value.getViewType && value.getViewType() === VIEW_HOME && !value.first)
          value.refresh();
      })
    );
  }

  copyOldSettings() {
    // first load: carry the engine settings over from ZK Pipeline (it never deletes anything)
    const adapter = this.app.vault.adapter,
      configDir = this.app.vault.configDir;
    const getOldFile = (name) => async () => {
      const oldPath = configDir + '/plugins/' + name + '/data.json';
      return (await adapter.exists(oldPath)) ? adapter.read(oldPath) : null;
    };
    const migrated = getWhMigrateOld(this.settings, {
      steps: [getWhEngineStep(getOldFile('zk-pipeline'))],
      save: () => this.saveSettings()
    }).catch(() => {
      // an old settings file that cannot be read is skipped; the new defaults stay
    });
    this.app.workspace.onLayoutReady(async () => {
      require('./open-home-once.js').startHomeThenOpenOnce(this); // Home starts, then opens once on a fresh vault
      await migrated;
    });
  }

  // Free the models' memory when the plugin stops (kit rule: release on unload).
  onunload() {
    this.homeKeptFeed = undefined; // (the Home feed parked for Back: its elements go with the plugin)
    if (this.home) this.home.stop();
    if (this.thumbs) this.thumbs.release();
    if (this.filingTimer) globalThis.clearTimeout(this.filingTimer);
    if (this.ollamaClient)
      this.ollamaClient.release().catch(() => {
        // on unload nobody is left to tell; the model frees itself after its idle time
      });
  }

  // ---------- parts ----------
  // Switching Behind the scenes on after load starts filing at once (no reload); the filing switch itself is
  // engineOn() in atomic-wiring.js.
  syncParts() {
    if (this.features && this.features.isOn('engine')) this.scheduleFiling();
  }

  // The optional card labels ride on their own tick, only while filing is on and the window is shown.
  tickLabels() {
    if (!isAnyWindowShown(this.app)) return;
    if (this.engineOn()) this.labelTick();
  }

  // ---------- Behind the scenes: search and filing, in atomic-wiring.js ----------
  openEngineSearch() {
    new EngineSearchModal(this.app, this).open();
  }

  async openHit(hit) {
    if (!hit.here) {
      openOtherVault(hit.uri);
      return;
    }
    const file = this.app.vault.getAbstractFileByPath(normalizePath(hit.rel));
    if (file instanceof TFile) await this.app.workspace.getLeaf(false).openFile(file);
    else await this.app.workspace.openLinkText(hit.title, '', false);
  }

  async openNote(name) {
    if (name) await this.app.workspace.openLinkText(name, '', false);
  }

  // The board lives in settings > Behind the scenes > What is happening; the commands open it there.
  // Obsidian draws a plugin's tab only when open() has finished building the window, so the tab is asked for a moment
  // after open().
  openBoard() {
    if (this.settingTab) this.settingTab.showPath(['engine', 'happening']);
    const setting = this.app.setting;
    if (setting && typeof setting.open === 'function') {
      setting.open();
      window.setTimeout(() => {
        if (typeof setting.openTabById === 'function') setting.openTabById(this.manifest.id);
      }, SETTINGS_TAB_DELAY_MS);
    } else getWhNotify('Open Settings, then Loom-Scroll, then Behind the scenes.');
  }

  // the read-only line on the settings Look tab: which build this device runs (the phone check after iCloud syncs)
  getBuildLine() {
    const stamp = LP_BUILT_AT.slice(0, BUILD_TIME_CHARS).replace('T', ' '),
      time = /^\d{4}-/.test(LP_BUILT_AT) ? ' · ' + stamp + ' UTC' : '';
    return 'Build ' + this.manifest.version + time;
  }

  openSettings() {
    this.openBoard();
  }
  // ---------- the zones and the feed, from this vault's notes (zones.js builds them; useMock is only for the harness
  // page) ----------
  async getHomeData() {
    if (this.useMock) return WH_MOCK;
    await this.home.start();
    if (this.review) await this.review.refresh();
    const payload = getWhHomeShape(this.home.channels);
    this.recap = payload.recap;
    this.recapState = payload.recapState;
    return payload;
  }

  // The same data without waiting for the jobs: what the channels offer right now (the view calls it when a channel
  // changes).
  getHomeNow() {
    const payload = getWhHomeShape(this.home.channels);
    this.recap = payload.recap;
    this.recapState = payload.recapState;
    return payload;
  }

  // "Got it": the kit's createRecap moves its look mark; it is kept in data.json as `seen`.
  async markSeen() {
    if (!this.recap) return;
    await this.recap.act({}, 'caught', {});
    this.settings.seen = this.recapState.lastSeen;
    await this.saveSettings();
  }

  // Undo last put-away: through an open Home (it also shows the card again), else straight through Loom's undoLast.
  async undoPutAway() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_HOME))
      if (leaf.view && leaf.view.lastAway) return leaf.view.undoLastAway();
    return this.home ? this.home.undoLast() : { done: false };
  }

  refreshHomes() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_HOME))
      if (leaf.view && leaf.view.refresh) leaf.view.refresh();
  }

  // After an undo the user asked for: an open Home shows the cards of that type at once (home-next-card.ts), not in the
  // "new cards are waiting" line.
  async showFreshHomes(type) {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_HOME))
      if (leaf.view && leaf.view.showNextCard) await leaf.view.showNextCard({ type });
  }

  applyLookAll() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_HOME)) {
      const value = leaf.view;
      if (value && value.applyLook) {
        value.applyLook();
        value.drawFeed();
      }
    }
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_LOOM_PANEL))
      if (leaf.view && leaf.view.applyLookIfOpen) leaf.view.applyLookIfOpen();
  }

  // Home lives in the main area (a tab), never the side panel. One at a time.
  async openHome() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_HOME)[0];
    if (!leaf) {
      // (Home opened anew deals the tide scroll afresh; Back from a note never comes here, so it keeps the order)
      if (!this.useMock && this.home) this.home.startNewOpen();
      leaf = workspace.getLeaf(false);
      await leaf.setViewState({ type: VIEW_HOME, active: true });
    }
    workspace.revealLeaf(leaf);
    return leaf.view;
  }
}

// the Home box, the labels, the pictures, the loops and Dealer, and the self test: methods kept in their own files
mixInGroups(LoomPersonal.prototype, [
  getHomeBoxMethods(),
  getImageMethods(),
  getPictureCacheMethods(),
  getDeviceMethods(),
  getLaidBoardsMethods(),
  getLabelMethods(),
  getLabelTickMethods(),
  getLoopAndDealerMethods(),
  getPersonalSelfTestMethods()
]);

// search and filing on the in-plugin bolts: the switch, the schedule, the board, the jobs (atomic-wiring.js)
applyAtomicMethods(LoomPersonal.prototype);

// the AI choice: getAi(), and this.ollama (the model client that follows the choice; the name stays)
Object.assign(LoomPersonal.prototype, getAiMethods());
Object.defineProperty(LoomPersonal.prototype, 'ollama', getModelProperty(/** @type {any} */ (kitIo).kitRequest));
require('./no-ask-wiring.js').applyNoAsk(LoomPersonal.prototype); // AI Off: no Ask on Home (no-ask-wiring.js)
require('./home-wire-choice.js').applyHomeWireChoice(LoomPersonal.prototype); // this.home: Personal's or the Off wire

module.exports = LoomPersonal;
