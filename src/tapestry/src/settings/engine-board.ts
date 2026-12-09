// caps: none
// Tapestry (view): Loom Personal's words and dialogs for filing: the notices a Behind the scenes job shows, and the
// Add a quick note and Compare two phrases windows. The windows are the kit's (engine-ui.ts); they ask the plugin's
// `engine` door, which answers from the in-plugin filing (atomic-wiring.js). The board itself is drawn by
// engine-happening-page.ts.
// Tested in Node: tapestry/test/settings/engine-board.test.js.
const { createEngineDialogs } = require('../engine-panel/engine-dialogs.ts');
const { getWhNotify } = require('./notices.ts');

// Behind the scenes (search and filing): classes are wh-en-* (css: tp-en-*), so nothing collides with Home's own
// wh-hint, wh-row and the like.
const WH_EN = 'wh-en';
// every sentence below is a draft the user approves
const WH_EN_JOBS = {
  process: 'Filing what is waiting. The result shows in Behind the scenes.',
  preview: 'Preview started. Nothing will be written to the vault.',
  lint: 'Checking links. The result shows in Behind the scenes.',
  lint_fix: 'Linking notes that have no working link.',
  reindex: 'Rebuilding the index.',
  doctor: 'Checking the setup. The result shows in Behind the scenes.'
};
const NOTE_SAVED = 'Note saved. It will be filed in a few minutes.';

const { AddNoteModal: KitAddNoteModal, CompareModal } = createEngineDialogs({
  // kit engine-ui.js
  cls: {
    text: WH_EN + '-textarea',
    foot: WH_EN + '-foot',
    hint: WH_EN + '-hint',
    compare: WH_EN + '-compare',
    verdict: WH_EN + '-compare-verdict',
    facts: WH_EN + '-facts',
    error: WH_EN + '-error'
  },
  stopFrom: 'Behind the scenes' // (the kit also builds a recording window; this build never opens it)
});

/** Add a quick note: the same window, with filing's own words after Save note (nothing is "being filed now"). */
class AddNoteModal extends KitAddNoteModal {
  async save() {
    const text = String(this.input.value || '').trim();
    if (!text) {
      getWhNotify('There is nothing to save yet.');
      return;
    }
    this.button.disabled = true;
    try {
      await this.plugin.engine.call('/api/add', this.plugin.withVault({ text }));
      getWhNotify(NOTE_SAVED);
      this.close();
    } catch (error) {
      this.button.disabled = false;
      getWhNotify(error.message);
    }
  }
}

if (typeof module !== 'undefined') module.exports = { WH_EN, WH_EN_JOBS, AddNoteModal, CompareModal };
