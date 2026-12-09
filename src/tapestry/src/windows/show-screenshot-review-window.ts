// caps: none
// Screenshot review window: one phone screenshot's text in an editable box, so a typo or a garbled bit can be fixed
// before the note is made. "File it" answers with the text as it now stands, "Skip for now" leaves this screenshot
// waiting and shows the next, "Trash" sets it aside in the trash folder (no note; never deleted), "Pause, do the rest
// later" (or closing the window) stops the round so a break in a big batch costs nothing. A warning line shows when
// the text looks garbled. Nothing is written here.
// getShotReviewResult(action, text, kind?) -> { action: 'file', body, kind? } | { action: 'skip' } |
//   { action: 'trash' } | { action: 'pause' } (pure)
// makeShotReviewModalOf(Modal) -> class ShotReviewModal(app, job, done): Obsidian's Modal is passed in so this file
//   stays Node-testable. job = { shot: { body }, garble: { isGarbled, reason }, place (not shown: no totals),
//   kinds?: the kinds to offer as one-tap buttons, guess?: a promise of the model's guess (a kind or null) };
//   done(result) is called exactly once. The guess is pre-selected when it arrives, unless the user already picked;
//   tapping the chosen kind again clears it; it never blocks "File it".
// Tested in Node (test/windows/show-screenshot-review-window.test.js).
// Tags (user, 2026-11-07: "everything needs to be tagged before it's put into the vault"): a kind other than "other" is
// a tag, the tag box adds more, and "File it" stays off with a hint until there is at least one.
// getCleanTags(typed) -> the typed tags (split on commas/spaces, # dropped, no repeats, never only digits) (pure)
// getCanFile(kind, tags) -> whether there is a tag to file with (pure)
// Topics (the approved topic list, see shuttle topic-tags.ts): job.topics = the list, job.topicGuess = a promise of 1-2
// topics from it (the model picks only from the list). They arrive as removable chips (`lp-shot-topic`) that count as
// tags and are filed with the typed ones. A typed tag that is not on the list (and not a kind) gets an "Add "x" to
// topic list" button (`lp-shot-add-topic`, job.addTopic(tag)). No list, no chips and no buttons: filing is as before.
// Tested in Node (test/windows/show-screenshot-review-topics.test.js).
// Keys (shot-review-keys.ts): Enter files (Ctrl+Enter in the text box), 1-8 pick that kind, S skips, T trashes, Esc
// pauses. They sit on the window itself, so they act only while it has the focus (never global), and the window takes
// the focus when it opens: click into the text to fix a typo. No totals (the ADHD rules): the title says what to check
// and nothing about how many wait. A small "guessing…" sign sits in the kind row while the model's guesses are coming.
// Tested in Node (test/windows/show-screenshot-review-keys.test.js).
// Name (an event, a person or a project): one field with the title or name the new note will have, guessed by rules and
// then by the local model, and chips for the People notes it matches (show-screenshot-name-field.ts). job.titleGuess,
// job.nameGuess and job.findPeople feed it; "File it" answers with name and pick (the person chosen) too, and stays off
// while two People notes match and none is chosen. Tested in Node (test/windows/show-screenshot-name-field.test.js).
const { getOffListTags } = require('../../../shuttle/src/home/topic-tags.ts');
const { getShotReviewKey, getTypingOf } = require('./shot-review-keys.ts');
const { makeNameField, joinNameField } = require('./show-screenshot-name-field.ts');
const { drawMoreMenu } = require('./draw-more-menu.ts');
const { markWindowLook } = require('./mark-window-look.ts');
const BOX_ROWS = 6;
const TAG_SPLIT = /[\s,]+/;
const TAG_UNSAFE = /[^\p{L}\p{N}_/-]/gu;
const ONLY_DIGITS = /^\d+$/;
const NO_TAG_KIND = 'other';

type ReviewAction = 'file' | 'skip' | 'trash' | 'pause';

function getCleanTags(typed: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const word of String(typed || '').split(TAG_SPLIT)) {
    const tag = word.replace(/^#+/, '').replace(TAG_UNSAFE, '');
    if (!tag || ONLY_DIGITS.test(tag) || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag);
  }
  return tags;
}

function getCanFile(kind: string, tags: string[]): boolean {
  return (!!kind && kind !== NO_TAG_KIND) || tags.length > 0;
}

type Picked = { kind?: string; tags?: string[]; name?: string; pick?: string };

/** @param picked the kind (text), or { kind, tags, name, pick } the user picked and typed */
function getShotReviewResult(action: ReviewAction, text: string, picked?: string | Picked) {
  if (action !== 'file') return { action };
  const chosen: Picked = typeof picked === 'string' ? { kind: picked } : picked || {};
  const { kind, tags, name, pick } = chosen;
  const result: { action: string; body: string } & Picked = { action, body: String(text).trim() };
  if (kind) result.kind = kind;
  if (tags && tags.length) result.tags = tags;
  if (name) result.name = name;
  if (pick) result.pick = pick;
  return result;
}

const getKindLabel = (kind: string): string => kind.charAt(0).toUpperCase() + kind.slice(1);

type KindPicker = { getChosen: () => string; choose: (kind: string) => void; sign: any };

/**
 * The kind is one chip ("Other ▾") that opens the 210 px list of kinds (the Sort window's chip). The guess (a promise)
 * pre-selects its kind when it arrives, but never over a pick the user made, and never after the window is answered;
 * choosing the chosen kind again clears it (so does its key).
 */
function makeKindPicker(setup: {
  parent: any;
  kinds: string[];
  guess: Promise<string | null> | undefined;
  isOpen: () => boolean;
  changed: () => void;
  hasSign: boolean;
}): KindPicker {
  const { parent, kinds, guess, isOpen, changed, hasSign } = setup;
  let chosen = '';
  const buttons: { kind: string; button: any }[] = [];
  const chip = parent.createEl('button', { cls: 'lp-shot-kindchip', text: `${getKindLabel(NO_TAG_KIND)} ▾` });
  const list = parent.createDiv({ cls: 'lp-win-menu lp-shot-kindlist' });
  // (the "guessing…" sign sits straight after the kind list, before the topic chips: made here so it takes that place)
  const sign = hasSign ? parent.createSpan({ cls: 'lp-shot-guessing', text: 'guessing…' }) : null;
  const setListOpen = (shouldOpen: boolean) => list.toggleClass('is-open', shouldOpen);
  let isListOpen = false;
  chip.addEventListener('click', () => setListOpen((isListOpen = !isListOpen)));
  const choose = (kind: string) => {
    chosen = kind !== chosen ? kind : '';
    for (const entry of buttons) entry.button.toggleClass('is-selected', entry.kind === chosen);
    chip.setText(`${getKindLabel(chosen || NO_TAG_KIND)} ▾`);
    setListOpen((isListOpen = false));
    changed();
  };
  for (const kind of kinds) {
    const button = list.createEl('button', { cls: 'lp-shot-kind lp-win-item', text: getKindLabel(kind) });
    button.addEventListener('click', () => choose(kind));
    buttons.push({ kind, button });
  }
  const applyGuess = async () => {
    try {
      const kind = await guess;
      if (kind && kinds.includes(kind) && !chosen && isOpen()) choose(kind);
    } catch (error) {
      return; // a guess that fails is just no guess: nothing is selected and filing goes on
    }
  };
  if (guess) void applyGuess();
  return { getChosen: () => chosen, choose, sign };
}

/** A small "guessing…" sign while the model's guesses (kind, topics) are still coming; it is hidden (no gap left) when
 *  the last one has come or failed. No guesses, no sign. Static: no motion. */
function makeGuessSign(parent: any, ownSign: any, guesses: (Promise<unknown> | undefined)[]): void {
  const coming = guesses.filter((guess) => !!guess) as Promise<unknown>[];
  if (!coming.length) return;
  const sign = ownSign || parent.createSpan({ cls: 'lp-shot-guessing', text: 'guessing…' });
  let waiting = coming.length;
  const settle = () => {
    waiting -= 1;
    if (waiting <= 0) sign.style.display = 'none';
  };
  for (const guess of coming) guess.then(settle, settle);
}

const ANSWER_BUTTONS: { action: ReviewAction; text: string; cls: string }[] = [
  { action: 'file', text: 'File it', cls: 'lp-win-btn lp-win-solid' },
  { action: 'skip', text: 'Skip for now', cls: 'lp-win-btn' }
];
const MORE_ANSWERS: { action: ReviewAction; label: string; cls: string }[] = [
  { action: 'trash', label: 'Trash', cls: 'lp-shot-trash' },
  { action: 'pause', label: 'Pause, do the rest later', cls: 'lp-shot-pause' }
];

/** Home's one button row: File it (the one solid), Skip for now (outline), then the round "…" with Trash and Pause
 *  under it; each calls answer(action). @returns the File it button */
function makeAnswerButtons(parent: any, answer: (action: ReviewAction) => void): any {
  const row = parent.createDiv({ cls: 'lp-shot-buttons lp-win-acts' });
  let fileButton = null;
  for (const { action, text, cls } of ANSWER_BUTTONS) {
    const button = row.createEl('button', { cls, text });
    button.addEventListener('click', () => answer(action));
    if (action === 'file') fileButton = button;
  }
  drawMoreMenu(
    row,
    MORE_ANSWERS.map(({ action, label, cls }) => ({ label, cls, run: () => answer(action) }))
  );
  return fileButton;
}

/** The tag box under the kinds: words typed there are tags (commas or spaces between them). */
function makeTagBox(parent: any, changed: () => void): any {
  const box = parent.createEl('input', {
    cls: 'lp-shot-tags',
    attr: { type: 'text', placeholder: 'Tags: recipe, home, idea', 'aria-label': 'Tags' }
  });
  box.addEventListener('input', changed);
  return box;
}

type TagGate = {
  getTags: () => string[];
  sync: () => void;
  fileButton: any;
  addTopics: (topics: string[]) => void;
  isOpen: () => boolean;
};

/** The removable topic chips (the model's suggestions from the approved topic list). Tapping a chip removes it. With a
 *  topic list there is also a "+ topic" chip that opens the list of the topics not chosen yet. */
function makeTopicChips(parent: any, changed: () => void, topics: string[]) {
  let drawn: any[] = []; // the chips and list now on the chips line (no wrapper box: they are its own flex items)
  let chips: string[] = [];
  let isListOpen = false;
  const draw = () => {
    for (const old of drawn) old.remove();
    drawn = [];
    for (const topic of chips) {
      const chip = parent.createEl('button', {
        cls: 'lp-shot-topic',
        text: topic,
        attr: { title: 'Remove this topic' }
      });
      drawn.push(chip);
      chip.createSpan({ cls: 'lp-shot-topic-x', text: ' ×' });
      chip.addEventListener('click', () => {
        chips = chips.filter((other) => other !== topic);
        draw();
        changed();
      });
    }
    drawAddTopic();
  };
  const drawAddTopic = () => {
    const rest = topics.filter((topic) => !chips.includes(topic));
    if (!rest.length) return;
    const add = parent.createEl('button', {
      cls: 'lp-shot-topic-add',
      text: '+ topic',
      attr: { title: 'Add a topic' }
    });
    const list = parent.createDiv({ cls: 'lp-win-menu lp-shot-topiclist' + (isListOpen ? ' is-open' : '') });
    drawn.push(add, list);
    add.addEventListener('click', () => {
      isListOpen = !isListOpen;
      list.toggleClass('is-open', isListOpen);
    });
    for (const topic of rest) {
      const pick = list.createEl('button', { cls: 'lp-win-item', text: topic });
      pick.addEventListener('click', () => {
        isListOpen = false;
        chips.push(topic);
        draw();
        changed();
      });
    }
  };
  draw();
  return {
    get: () => chips,
    add: (added: string[]) => {
      for (const topic of added) if (!chips.includes(topic)) chips.push(topic);
      draw();
      changed();
    }
  };
}

/** Under the tag box: a button for each typed tag that is not on the topic list ("Add "x" to topic list"). */
function makeOffListOffers(parent: any, job: any) {
  const row = parent.createDiv({ cls: 'lp-shot-offlist' });
  const topics: string[] = [...(job.topics || [])];
  return (typed: string[]) => {
    row.empty();
    for (const tag of getOffListTags(typed, topics, job.kinds || [])) {
      const button = row.createEl('button', { cls: 'lp-shot-add-topic', text: `Add "${tag}" to topic list` });
      button.addEventListener('click', async () => {
        topics.push(tag);
        row.empty();
        if (job.addTopic) await job.addTopic(tag);
      });
    }
  };
}

/** The tag box, the topic chips and their hint. sync() turns File it on only with a tag (a kind other than "other", a
 *  topic chip or a typed one) and says why when it is off. */
function makeTagGate(parents: { card: any; chips: any }, getKind: () => string, job: any): TagGate {
  const { card: parent, chips: chipsParent } = parents;
  const gate: TagGate = {
    getTags: () => [],
    sync: () => {},
    fileButton: null,
    addTopics: () => {},
    isOpen: () => true
  };
  const hasList = !!(job.topics && job.topics.length);
  const chips = makeTopicChips(chipsParent, () => gate.sync(), hasList ? job.topics : []);
  const box = makeTagBox(parent, () => gate.sync());
  const offers = hasList ? makeOffListOffers(parent, job) : () => {};
  const hint = parent.createDiv({ cls: 'lp-shot-tag-hint' });
  const getTyped = () => getCleanTags(box.value);
  gate.addTopics = (topics) => hasList && chips.add(topics);
  gate.getTags = () => getCleanTags([...chips.get(), ...getTyped()].join(' '));
  gate.sync = () => {
    const canFile = getCanFile(getKind(), gate.getTags());
    if (gate.fileButton) gate.fileButton.disabled = !canFile;
    hint.setText(canFile ? '' : 'Add a tag to file it: pick a kind or type one.');
    offers(getTyped());
  };
  return gate;
}

/** Pre-fills the chips from the topic guess (a promise of topics); a failed guess is just no chips. */
async function applyTopicGuess(job: any, gate: TagGate): Promise<void> {
  try {
    const topics = await job.topicGuess;
    if (Array.isArray(topics) && gate.isOpen()) gate.addTopics(topics);
  } catch (error) {
    return; // no guess: nothing is added and filing goes on
  }
}

/** The title, a warning when the text looks garbled, and the editable text box. @returns the box */
function drawShotText(modal: any, job: any): any {
  const { shot, garble } = job;
  markWindowLook(modal.modalEl, ['lp-shot-review']);
  const what = shot.type === 'voice' ? 'voice note' : 'screenshot';
  modal.titleEl.setText(`Check ${what}`); // no "3 of 700": a total only pressures
  if (garble.isGarbled) modal.contentEl.createDiv({ cls: 'lp-shot-warn', text: `Check this one: ${garble.reason}` });
  modal.contentEl.createDiv({
    cls: 'lp-win-sub',
    text: 'Fix any typos, then file it. Sensitive numbers are already removed.'
  });
  const card = modal.contentEl.createDiv({ cls: 'lp-win-card' });
  const box = card.createEl('textarea', { cls: 'lp-shot-box', attr: { rows: String(BOX_ROWS) } });
  box.value = shot.body;
  const chips = card.createDiv({ cls: 'lp-shot-chips' }); // the kind chip, the topic chips and "+ topic", one line
  return { box, card, chips };
}

/** A key pressed in the window: answers or picks a kind, and takes the key so a focused button does not also click. */
function handleShotReviewKey(modal: any, press: any): void {
  const answer = getShotReviewKey(press, { kinds: modal.job.kinds, typing: getTypingOf(press.target) });
  if (!answer) return;
  press.preventDefault();
  press.stopPropagation();
  if (!('kind' in answer)) modal.makeAnswer(answer.action);
  else if (modal.picker && !modal.isAnswered) modal.picker.choose(answer.kind);
}

/** The keys sit on the window itself, so they act only while it has the focus; it takes the focus when it opens (not
 *  the text box, where S, T and digits are text). */
function listenForKeys(modal: any): void {
  const { modalEl } = modal;
  modalEl.addEventListener('keydown', (press: any) => handleShotReviewKey(modal, press));
  modalEl.tabIndex = -1;
  modalEl.focus();
}

/** The kind picker on the chips line (none without kinds); its sign is made when a guess is still coming. */
function makePickerFor(modal: any, chips: any): KindPicker | null {
  const { kinds, guess, topicGuess } = modal.job;
  if (!kinds || !kinds.length) return null;
  return makeKindPicker({
    parent: chips,
    kinds,
    guess,
    isOpen: () => !modal.isAnswered,
    changed: () => modal.gate && modal.gate.sync(),
    hasSign: !!guess || !!topicGuess
  });
}

/** @param {any} Modal Obsidian's Modal class */
function makeShotReviewModalOf(Modal: any) {
  return class ShotReviewModal extends Modal {
    job: any;
    done: (result: any) => void;
    isAnswered = false;
    hasInitialInputFocus = false; // Obsidian would put the cursor in the text box after onOpen; the window takes it
    box: any;
    picker: KindPicker | null = null;
    gate: TagGate | null = null;
    nameField: any = null;
    constructor(app: any, job: any, done: (result: any) => void) {
      super(app);
      this.job = job;
      this.done = done;
    }
    getKind() {
      return this.picker ? this.picker.getChosen() : '';
    }
    makeAnswer(action: ReviewAction) {
      if (this.isAnswered) return;
      const tags = this.gate ? this.gate.getTags() : [];
      if (action === 'file' && (!getCanFile(this.getKind(), tags) || this.nameField.isBlocking())) return;
      this.isAnswered = true;
      const named = action === 'file' ? this.nameField.getAnswer() : {};
      this.done(getShotReviewResult(action, this.box ? this.box.value : '', { kind: this.getKind(), tags, ...named }));
      this.close();
    }
    onOpen() {
      const { guess } = this.job;
      const { box, card, chips } = drawShotText(this, this.job);
      this.box = box;
      const sync = () => this.gate && this.gate.sync();
      this.picker = makePickerFor(this, chips);
      const link = { getKind: () => this.getKind(), isOpen: () => !this.isAnswered, changed: sync };
      this.nameField = makeNameField(card, this.job, link);
      this.gate = makeTagGate({ card, chips }, () => this.getKind(), this.job);
      this.gate.isOpen = () => !this.isAnswered;
      this.gate.fileButton = makeAnswerButtons(card, (action) => this.makeAnswer(action));
      joinNameField(this.nameField, this.gate);
      this.gate.sync();
      if (this.job.topicGuess) void applyTopicGuess(this.job, this.gate);
      makeGuessSign(card, this.picker ? this.picker.sign : null, [guess, this.job.topicGuess]);
      listenForKeys(this);
    }
    onClose() {
      if (!this.isAnswered) {
        this.isAnswered = true;
        this.done(getShotReviewResult('pause', ''));
      }
      this.contentEl.empty();
    }
  };
}

if (typeof module !== 'undefined')
  module.exports = { getShotReviewResult, getCleanTags, getCanFile, makeShotReviewModalOf };
