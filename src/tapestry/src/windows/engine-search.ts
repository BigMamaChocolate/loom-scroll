// caps: engine
// Tapestry (view): Work Assistant: "Search with the engine" (ZK Pipeline's "Ask my notes" modal): type a question, land
// on the note that answers it.
const { SuggestModal } = require('obsidian');
const { getKtSamePath } = require('../../../shuttle/src/view-models/text-format.ts');
const { renderWhHit } = require('../settings/notices.ts');
const { WH_EN } = require('../settings/engine-board.ts');
const { markWindowLook } = require('./mark-window-look.ts');

const WH_MIN_QUESTION = 3; // letters before a search runs
const WH_TYPING_PAUSE = 220; // milliseconds of quiet before a search runs
const getWhSleep = (millis) => new Promise((resolve) => window.setTimeout(resolve, millis));

// A vault that runs its own engine (plugin.ownEngine) knows only itself, so its search stays in this vault.
function getWhSearchEverywhere(plugin) {
  return plugin.ownEngine ? false : plugin.settings.engine.searchOtherVaults;
}

class EngineSearchModal extends SuggestModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.turn = 0;
    this.last = [];
    this.limit = 8;
    markWindowLook(this.modalEl, ['lp-engine-search']); // Home's rust search bar, 48 px rows (tag-promote-search.css)
    this.emptyStateText = 'Type a question, for example: what is my favorite color';
    this.setPlaceholder('Search your notes');
    this.setInstructions([
      { command: '↑↓', purpose: 'choose' },
      { command: '↵', purpose: 'open the note' },
      { command: 'esc', purpose: 'close' }
    ]);
  }

  async getSuggestions(query) {
    const question = query.trim();
    if (question.length < WH_MIN_QUESTION) {
      this.last = [];
      this.emptyStateText = 'Type a question, for example: what is my favorite color';
      return [];
    }
    const mine = ++this.turn;
    await getWhSleep(WH_TYPING_PAUSE); // wait for a pause in typing
    if (mine !== this.turn) return this.last;
    try {
      const answer = await this.plugin.engine.call(
        '/api/ask',
        this.plugin.withVault({
          q: question,
          everywhere: getWhSearchEverywhere(this.plugin)
        })
      );
      if (mine !== this.turn) return this.last;
      const here = this.plugin.vaultPath();
      this.last = answer.hits.map((hit) =>
        Object.assign(hit, { weak: !answer.strong, here: getKtSamePath(hit.vault_path, here) })
      );
      this.emptyStateText = 'No notes are indexed yet. Once something has been filed, search again.';
    } catch (error) {
      this.last = [];
      this.emptyStateText = error.message;
    }
    return this.last;
  }

  renderSuggestion(hit, element) {
    renderWhHit(WH_EN, hit, element);
  }

  onChooseSuggestion(hit) {
    return this.plugin.openHit(hit);
  }
}

if (typeof module !== 'undefined') module.exports = { EngineSearchModal, getWhSearchEverywhere };
