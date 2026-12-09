// caps: none
// The Note Taker engine's three small dialogs, which My Therapist, ZK Pipeline and Loom Personal each had a copy of:
// "Add a quick note", "Would these become one note?" (compare) and "Record a call". Needs Obsidian (Modal, Notice,
// Setting).
// createEngineDialogs({ cls, stopFrom, recordTitle, afterRecord })
//   cls: the plugin's class names { text, foot, hint, compare, verdict, facts, error } (each plugin keeps its own
//   look);
//   stopFrom: where the person stops a recording ("Behind the scenes", "the dashboard"); recordTitle: default call
//   name;
//   afterRecord(plugin): what opens once recording has started (the panel / the dashboard).
// The plugin passed to each dialog needs plugin.engine (kit engine.js) and plugin.withVault(body).
// Returns { AddNoteModal, CompareModal, RecordModal } (new X(app, plugin).open()).
// Tested in Node: tapestry/test/engine-panel/engine-dialogs.test.js.
const SAVE_ERROR_MS = 8000;
const RECORD_ERROR_MS = 10000;
const SCORE_DIGITS = 2;

function makeAddNoteModal(Modal, Notice, cls) {
  return class AddNoteModal extends Modal {
    constructor(app, plugin) {
      super(app);
      this.plugin = plugin;
    }
    onOpen() {
      const { contentEl } = this;
      this.titleEl.setText('Add a quick note');
      this.input = contentEl.createEl('textarea', {
        cls: cls.text,
        attr: { rows: '6', placeholder: 'A thought, a to-do, something to remember' }
      });
      const foot = contentEl.createDiv({ cls: cls.foot });
      foot.createSpan({ cls: cls.hint, text: 'Ctrl+Enter saves. It is filed into this vault in your own words.' });
      this.button = foot.createEl('button', { cls: 'mod-cta', text: 'Save note' });
      this.button.addEventListener('click', () => this.save());
      this.input.addEventListener('keydown', (evt) => {
        if (evt.key === 'Enter' && (evt.ctrlKey || evt.metaKey)) {
          evt.preventDefault();
          this.save();
        }
      });
      window.setTimeout(() => this.input.focus(), 0);
    }
    async save() {
      const text = String(this.input.value || '').trim();
      if (!text) {
        new Notice('There is nothing to save yet.');
        return;
      }
      this.button.disabled = true;
      try {
        const reply = await this.plugin.engine.call('/api/add', this.plugin.withVault({ text }));
        new Notice(
          reply.filing ? 'Note saved. It is being filed now.' : 'Note saved. It will be filed when the watcher runs.'
        );
        this.close();
      } catch (error) {
        this.button.disabled = false;
        new Notice(error.message, SAVE_ERROR_MS);
      }
    }
    onClose() {
      this.contentEl.empty();
    }
  };
}

// the verdict and its facts, drawn under the two phrases
function drawCompareResult(result, cls, reply) {
  result.empty();
  result.createDiv({ cls: cls.verdict, text: reply.one_note ? 'One note' : 'Two notes' });
  result.createDiv({ text: reply.explanation });
  const facts = result.createEl('dl', { cls: cls.facts });
  const getFact = (name, value) => {
    facts.createEl('dt', { text: name });
    facts.createEl('dd', { text: value });
  };
  getFact(
    'Similarity',
    `${reply.similarity.toFixed(SCORE_DIGITS)} (candidates from ${reply.candidate_floor.toFixed(SCORE_DIGITS)}, ` +
      `merging from ${reply.merge_floor.toFixed(SCORE_DIGITS)})`
  );
  getFact('The model says', reply.says + (reply.reason ? `: ${reply.reason}` : ''));
  if (reply.adds) getFact('It would add', reply.adds);
  getFact('Merge style', reply.merge_style);
}

function makeCompareModal(Modal, Notice, cls) {
  return class CompareModal extends Modal {
    constructor(app, plugin) {
      super(app);
      this.plugin = plugin;
    }
    onOpen() {
      const { contentEl } = this;
      this.titleEl.setText('Would these become one note?');
      this.a = contentEl.createEl('textarea', {
        cls: cls.text,
        attr: { rows: '2', placeholder: 'First phrase, for example: I love walking my dog' }
      });
      this.b = contentEl.createEl('textarea', {
        cls: cls.text,
        attr: { rows: '2', placeholder: 'Second phrase, for example: I like spending time with my dog' }
      });
      const foot = contentEl.createDiv({ cls: cls.foot });
      foot.createSpan({ cls: cls.hint, text: 'Uses your real models and your current settings.' });
      this.button = foot.createEl('button', { cls: 'mod-cta', text: 'Compare' });
      this.button.addEventListener('click', () => this.run());
      this.result = contentEl.createDiv({ cls: cls.compare });
    }
    async run() {
      const first = String(this.a.value || '').trim(),
        second = String(this.b.value || '').trim();
      if (!first || !second) {
        new Notice('Type both phrases first.');
        return;
      }
      this.button.disabled = true;
      this.result.empty();
      this.result.createDiv({ cls: cls.hint, text: 'Asking the model. This takes a few seconds.' });
      try {
        drawCompareResult(this.result, cls, await this.plugin.engine.call('/api/compare', { a: first, b: second }));
      } catch (error) {
        this.result.empty();
        this.result.createDiv({ cls: cls.error, text: error.message });
      }
      this.button.disabled = false;
    }
    onClose() {
      this.contentEl.empty();
    }
  };
}

function makeRecordModal({ Modal, Notice, Setting }, options) {
  const cls = options.cls;
  return class RecordModal extends Modal {
    constructor(app, plugin) {
      super(app);
      this.plugin = plugin;
      this.title = options.recordTitle || 'Call';
      this.them = 'Them';
    }
    onOpen() {
      const { contentEl } = this;
      this.titleEl.setText('Record a call');
      contentEl.createEl('p', {
        cls: cls.hint,
        text: 'Your microphone is recorded as Me. Whatever the PC plays is the other side.'
      });
      new Setting(contentEl)
        .setName('What to call it')
        .addText((field) => field.setValue(this.title).onChange((value) => (this.title = value)));
      new Setting(contentEl)
        .setName('Name for the other side')
        .addText((field) => field.setValue(this.them).onChange((value) => (this.them = value)));
      new Setting(contentEl).addButton((button) =>
        button
          .setButtonText('Start recording')
          .setCta()
          .onClick(() => this.start())
      );
    }
    async start() {
      try {
        await this.plugin.engine.call(
          '/api/record/start',
          this.plugin.withVault({ title: this.title, them: this.them })
        );
        new Notice(
          `Recording. Stop it from ${options.stopFrom || 'the status bar'} or the status bar when the call ends.`
        );
        this.close();
        if (options.afterRecord) await options.afterRecord(this.plugin);
        this.plugin.refresh();
      } catch (error) {
        new Notice(error.message, RECORD_ERROR_MS);
      }
    }
    onClose() {
      this.contentEl.empty();
    }
  };
}

function createEngineDialogs(options) {
  const { Modal, Notice, Setting } = require('obsidian');
  const AddNoteModal = makeAddNoteModal(Modal, Notice, options.cls);
  const CompareModal = makeCompareModal(Modal, Notice, options.cls);
  const RecordModal = makeRecordModal({ Modal, Notice, Setting }, options);
  return { AddNoteModal, CompareModal, RecordModal };
}

if (typeof module !== 'undefined') module.exports = { createEngineDialogs };
