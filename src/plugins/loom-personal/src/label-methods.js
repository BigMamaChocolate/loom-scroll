// caps: notes-read, local-model
// Loom Personal's optional card labels: a motif and one word per card from the local model. They run on the engine
// tick only, one card per tick, cached by card id + note mtime. getLabelMethods() returns methods that the plugin class
// takes on (Object.assign onto its prototype), so `this` is the plugin.
'use strict';
const { getWhIsPicture, getWhIsFiller } = require('../../../tapestry/src/art/images.ts');
const { getWhLabelKey, getWhLabelEntry, createWhLabeler } = require('../../../tapestry/src/art/labels.ts');
const { VIEW_HOME } = require('../../../tapestry/src/home/home-view.ts');
const { getWhLabelCandidates } = require('../../../bolts/src/work-plugin-rules/work-plugin-rules.ts');

const LABEL_MAX_TOKENS = 60; // a motif and one word need very little
const PAID_LABEL_CAP = 30; // label calls per local day when the AI choice is Anthropic or Other (Off and Local: no cap)

const LABEL_CALLS_KEY = 'loom-label-calls'; // this device's local storage: { day, n }, never settings or data.json

/** @returns {string} today's local date, the key the daily counter resets on */
function getLabelDay() {
  const date = new Date(Date.now());
  return date.getFullYear() + '-' + (date.getMonth() + 1) + '-' + date.getDate();
}

/** @returns {{ day: string, n: number }} today's paid-call count from local storage (a new day starts at 0) */
function getLabelCalls(plugin) {
  const app = plugin.app,
    saved = app && app.loadLocalStorage ? app.loadLocalStorage(LABEL_CALLS_KEY) : null,
    day = getLabelDay();
  return saved && saved.day === day && Number.isInteger(saved.n) ? saved : { day, n: 0 };
}

/** adds one to today's paid-call count in this device's local storage */
function countLabelCall(plugin) {
  const calls = getLabelCalls(plugin);
  if (plugin.app.saveLocalStorage) plugin.app.saveLocalStorage(LABEL_CALLS_KEY, { day: calls.day, n: calls.n + 1 });
}

/** @returns {object} the label methods, for Object.assign onto the plugin class */
function getLabelMethods() {
  return {
    /** @this {any} the plugin */
    getNoteMtime(path) {
      const vault = this.app && this.app.vault,
        file = path && vault && vault.getAbstractFileByPath ? vault.getAbstractFileByPath(path) : null;
      return file && file.stat ? file.stat.mtime : 0;
    },

    // The cached suggestion for a card, or null. A picture card takes its text card's (src). Nothing is ever asked from
    // here.
    /** @this {any} the plugin */
    labelFor(card, src) {
      if (!card || !this.settings || this.settings.labels === false || !this.settings.labelCache) return null;
      const base = getWhIsPicture(card) ? src : card;
      if (!base || !base.id || getWhIsPicture(base)) return null;
      const key = getWhLabelKey(base.id, this.getNoteMtime((base.paths || [])[0]));
      return getWhLabelEntry(this.settings.labelCache, key) || null;
    },

    /** @this {any} the plugin */
    getLabelViews() {
      return this.app.workspace
        .getLeavesOfType(VIEW_HOME)
        .map((leaf) => leaf.view)
        .filter((view) => view && view.planCards);
    },

    /** @this {any} the plugin */
    getLabelCandidates() {
      const cards = [];
      for (const view of this.getLabelViews()) cards.push(...view.planCards);
      return getWhLabelCandidates(
        cards,
        (card) => getWhLabelKey(card.id, this.getNoteMtime(card.paths[0])),
        (card) => !(card.paths || [])[0] || getWhIsPicture(card) || card.dealer || getWhIsFiller(card)
      );
    }
  };
}

/** @returns {object} the methods that make the labels on the engine tick, for Object.assign onto the plugin class */
function getLabelTickMethods() {
  return {
    /** @this {any} the plugin */
    isLabelling() {
      return !!this.app && !!this.settings && this.settings.labels !== false;
    },

    /** @this {any} the plugin */
    async labelTick() {
      if (this.labelBusy || !this.isLabelling()) return;
      this.labelBusy = true;
      try {
        await this.labelNextCard();
      } catch (error) {
        /* silent: Ollama off or a bad answer leaves the screen as it was */
      } finally {
        this.labelBusy = false;
      }
    },

    // true when the AI choice is paid (Anthropic or Other)
    /** @this {any} the plugin */
    isLabelPaid() {
      const choice = this.getAi && this.getAi().get().choice;
      return choice === 'anthropic' || choice === 'other';
    },

    /** @this {any} the plugin */
    async labelNextCard() {
      const candidates = this.getLabelCandidates();
      if (!candidates.length) return;
      const paid = this.isLabelPaid();
      if (paid && getLabelCalls(this).n >= PAID_LABEL_CAP) {
        if (this.labelWorked) {
          this.labelWorked = false;
          await this.ollama.release(); // the cap stops the batch: free the model, as an idle tick does
        }
        return;
      }
      if (!this.labeler) {
        const ask = async (prompt) => {
          if (this.isLabelPaid()) countLabelCall(this);
          return this.ollama.chatJson({
            system: prompt.system,
            user: prompt.user,
            schema: prompt.schema,
            maxTokens: LABEL_MAX_TOKENS
          });
        };
        this.labeler = createWhLabeler({ ask });
      }
      const result = await this.labeler.step(this.settings.labelCache, candidates);
      if (result.state === 'changed' || result.state === 'empty') await this.keepLabels(result);
      else if (result.state === 'idle' && this.labelWorked) {
        this.labelWorked = false;
        await this.ollama.release(); // the batch is over: free the model
      }
    },

    /** @this {any} the plugin */
    async keepLabels(result) {
      this.settings.labelCache = result.cache;
      this.labelWorked = true;
      await this.saveData(this.settings);
      if (result.state === 'changed') for (const view of this.getLabelViews()) view.relabel();
    }
  };
}

module.exports = { getLabelMethods, getLabelTickMethods };
