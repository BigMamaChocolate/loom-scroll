// caps: notes-read, notes-write, local-model
'use strict';
// Loom Personal: the engine-shaped door. The search window, Add a quick note and Compare two phrases were written to
// talk to a note engine with `plugin.engine.call(path, body)`; now they talk to this, which answers from the in-plugin
// filing bolts on any device. Only the three paths those windows use are answered.
// Tested in Node: test/atomic-door.test.js (and through test/atomic-wiring.test.js).
const { searchNotes } = require('../../../bolts/src/atomic-search/search-notes.ts');
const { saveQuickNote } = require('../../../bolts/src/atomic-maintenance/add-quick-note.ts');
const { comparePhrases } = require('../../../bolts/src/atomic-maintenance/compare-phrases.ts');

/** @returns {object} the compare window's snake_case answer, from the bolt's camelCase one */
function getCompareAnswer(result) {
  return {
    one_note: result.oneNote,
    explanation: result.explanation,
    similarity: result.similarity,
    candidate_floor: result.candidateFloor,
    merge_floor: result.mergeFloor,
    says: result.says,
    reason: result.reason,
    adds: result.adds,
    merge_style: result.mergeStyle
  };
}

/** @this {any} the plugin */
async function getAskAnswer(body) {
  const index = this.getAtomicIndex();
  await index.sync();
  const vault = { name: this.app.vault.getName(), path: this.vaultPath() };
  return searchNotes({ index, question: String(body.q || ''), vault, settings: this.getTuningValues() });
}

/** @this {any} the plugin */
async function makeAddAnswer(body) {
  const { inboxFolder } = this.getFilingFolders();
  const saved = await saveQuickNote({
    adapter: this.app.vault.adapter,
    inboxFolder,
    text: String(body.text || ''),
    now: Date.now()
  });
  this.scheduleFiling();
  return { filing: false, path: saved.path };
}

/** @this {any} the plugin */
async function getCompareReply(body) {
  const result = await comparePhrases({
    a: String(body.a || ''),
    b: String(body.b || ''),
    embed: (texts) => this.askEmbed(texts),
    chatJson: (request) => this.askChat(request),
    settings: this.getTuningValues()
  });
  return getCompareAnswer(result);
}

/** @returns {{ call: (path: string, body?: object) => Promise<any> }} the door for a plugin */
function makeAtomicDoor(plugin) {
  const answers = { '/api/ask': getAskAnswer, '/api/add': makeAddAnswer, '/api/compare': getCompareReply };
  return {
    call: async (path, body) => {
      const answer = answers[String(path).split('?')[0]];
      if (!answer) throw new Error('Not available here: ' + path);
      return answer.call(plugin, body || {});
    }
  };
}

if (typeof module !== 'undefined') module.exports = { makeAtomicDoor, getCompareAnswer };
