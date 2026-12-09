// caps: none
// "Tag notes by topic" window, in two steps, wearing Home's sheet (approved mock loom-windows-mock.html, 2026-11-11).
// STEP 1, the topic list: the topics your notes will be filed under (proposed from your notes, or the saved list), a
// card of 48 px rows (field + Remove): three, then "See all"; "Add a topic" is its last row. Rename, delete, add;
// two topics given one name become one. The foot: "Approve list and tag notes" (the solid) saves the list (the plugin's
// `topics` setting) and moves on; "Find topics from my notes" (outline).
// STEP 2, the review: every note that still needs a topic (or a type tag from a folder rule), one card per topic: its
// title, three rows then "See all" (title, tag field, Approve, a round "…" holding Skip), a hint line saying where the
// tags came from, and the card's one solid "Approve all in this topic". The foot: "← Topic list" (outline) and a round
// "…" holding "Folder rules" (opens the rules editor) and "Look again". Only approving writes (through job.approve). No
// count of notes: a line says when the local model is still asked, when Ollama could not be reached (the folder rules
// still work) and "No notes left to tag." when all are done.
// makeTagBackfillModalOf(Modal) -> class TagBackfillModal(app, job): Obsidian's Modal is passed in so this file stays
//   Node-testable. job = { rules, topics, saveRules(rules), saveTopics(list) -> Promise, findTopics(), assign(),
//   approve(path, tags) -> Promise<boolean>, openNote(path) }. The command fills it: showTopics(list), markReading(),
//   setProgress(done, total), setTopics(list), markTopicsDown(), showLoading(), setRows(rows), markDown(), markDone(),
//   touch(row).
// getTagsLeft(rows) -> how many notes still wait for a decision (pure; not shown)
// getLeftLine(left, isLoading) -> the status line, no count (pure)
// getSourceLine(rows, words?) -> "From a folder rule." / "From Ollama." (or "the AI") for notes still waiting (pure)
// Tested in Node (test/windows/tag-backfill-view.test.js).
const { getNormalTags } = require('../../../shuttle/src/home/tag-backfill.ts');
const { getCleanTopics, getTopicGroups } = require('../../../shuttle/src/home/topic-tags.ts');
const { getAiWords } = require('../../../shuttle/src/view-models/ai-words.ts');
const { drawMoreMenu } = require('./draw-more-menu.ts');
const { markWindowLook } = require('./mark-window-look.ts');

// The words that name a service come from job.words (shuttle ai-words, by the AI choice); a job with none speaks Local.
type TagWords = { tagDown: string; tagTopicsDown: string; tagModel: string };
const LOCAL_TAG_WORDS: TagWords = getAiWords('local');
const getWordsOf = (job: any): TagWords => (job && job.words) || LOCAL_TAG_WORDS;
const SAVE_FAILED_LINE = 'That change could not be saved. Try again.';
const SHOWN_ROWS = 3; // a list in a card shows three rows, then "See all" (law 4)

type Row = { path: string; title: string; tags: string[]; source: string; status: string };
type Cell = { line: any; box: any; source: any; approve: any; skip: any; shown: string };
type Hint = { el: any; rows: Row[] };
type View = {
  job: any;
  stage: 'topics' | 'review';
  draft: string[];
  topics: string[];
  rows: Row[];
  isLoading: boolean;
  isDown: boolean;
  progress: string;
  isTopicListFull: boolean;
  openGroups: Set<string>;
  bodyEl: any;
  leftEl: any;
  downEl: any;
  listEl: any;
  topicStatusEl: any;
  topicListEl: any;
  approveTopicsEl: any;
  cells: Map<string, Cell>;
  hints: Hint[];
};

function getTagsLeft(rows: { status: string }[]): number {
  return rows.filter((row) => row.status === 'pending').length;
}

function getLeftLine(left: number, isLoading: boolean): string {
  const base = left === 0 ? 'No notes left to tag.' : '';
  if (!isLoading) return base;
  return (base ? base + ' · a' : 'A') + 'sking the local model for the rest…';
}

function getSourceLine(rows: { source: string; status: string }[], tagWords: TagWords = LOCAL_TAG_WORDS): string {
  const sourceWords: Record<string, string> = { rule: 'a folder rule', model: tagWords.tagModel };
  const words = new Set<string>();
  for (const row of rows) if (row.status === 'pending' && sourceWords[row.source]) words.add(sourceWords[row.source]);
  return words.size ? `From ${[...words].join(' and ')}.` : '';
}

/** The "See all" row that closes a three-row list; picking it shows the rest. */
function drawSeeAll(parent: any, cls: string, show: () => void): void {
  parent.createEl('button', { cls: `lp-win-more ${cls}`, text: 'See all' }).addEventListener('click', show);
}

// ---------- step 1: the topic list ----------

function paintTopicStatus(view: View): void {
  if (!view.topicStatusEl) return;
  const down = view.isDown ? getWordsOf(view.job).tagTopicsDown : '';
  view.topicStatusEl.setText(view.isLoading ? view.progress || 'Reading your notes…' : down);
  if (view.approveTopicsEl) {
    view.approveTopicsEl.setText(
      getCleanTopics(view.draft).length ? 'Approve list and tag notes' : 'Folder rules only'
    );
  }
}

function paintTopicLine(view: View, index: number): void {
  const line = view.topicListEl.createDiv({ cls: 'wh-topic lp-win-row' });
  const attr = { type: 'text', 'aria-label': 'Topic' };
  const name = line.createEl('input', { cls: 'wh-topic-name lp-win-field', attr });
  name.value = view.draft[index];
  name.addEventListener('input', () => {
    view.draft.splice(index, 1, name.value);
    paintTopicStatus(view);
  });
  const remove = line.createEl('button', { cls: 'wh-topic-remove lp-win-btn', text: 'Remove' });
  remove.addEventListener('click', () => {
    view.draft.splice(index, 1);
    paintTopicLines(view);
    paintTopicStatus(view);
  });
}

/** The rows (three, then "See all"), and "Add a topic" as the card's last row. */
function paintTopicLines(view: View): void {
  if (!view.topicListEl) return;
  view.topicListEl.empty();
  const shown = view.isTopicListFull ? view.draft.length : Math.min(view.draft.length, SHOWN_ROWS);
  for (let index = 0; index < shown; index++) paintTopicLine(view, index);
  if (shown < view.draft.length) {
    drawSeeAll(view.topicListEl, 'wh-topic-all', () => {
      Object.assign(view, { isTopicListFull: true });
      paintTopicLines(view);
    });
  }
  const add = view.topicListEl.createEl('button', { cls: 'wh-topic-add lp-win-more', text: 'Add a topic' });
  add.addEventListener('click', () => {
    view.draft.push('');
    Object.assign(view, { isTopicListFull: true });
    paintTopicLines(view);
  });
}

/** Approving saves the cleaned list (renamed topics that now match merge into one), then assigns. */
async function approveTopics(view: View): Promise<void> {
  const topics = getCleanTopics(view.draft);
  Object.assign(view, { draft: topics, topics });
  try {
    await view.job.saveTopics(topics);
  } catch (error) {
    console.error('Loom: tag topics save failed', error);
    if (view.topicStatusEl) view.topicStatusEl.setText(SAVE_FAILED_LINE); // (Approve stays on: a second try works)
    return;
  }
  view.job.assign();
}

function paintTopicStep(view: View): void {
  const { bodyEl } = view;
  bodyEl.empty();
  bodyEl.createDiv({
    cls: 'wh-tag-intro lp-win-sub',
    text:
      'These are the topics your notes will be filed under. Rename, delete or add topics; two topics with the same ' +
      'name become one. Nothing is written to a note yet.'
  });
  Object.assign(view, { topicStatusEl: bodyEl.createDiv({ cls: 'wh-topic-status lp-tag-status lp-win-hint' }) });
  const card = bodyEl.createDiv({ cls: 'lp-win-card lp-tag-card' });
  Object.assign(view, { topicListEl: card.createDiv({ cls: 'wh-topic-list lp-win-rows' }) });
  const foot = bodyEl.createDiv({ cls: 'wh-topic-buttons lp-win-foot lp-win-acts' });
  const approve = foot.createEl('button', {
    cls: 'wh-topic-approve lp-win-btn lp-win-solid',
    text: 'Approve list and tag notes'
  });
  approve.addEventListener('click', () => approveTopics(view));
  foot
    .createEl('button', { cls: 'wh-topic-find lp-win-btn', text: 'Find topics from my notes' })
    .addEventListener('click', () => view.job.findTopics());
  Object.assign(view, { approveTopicsEl: approve });
  paintTopicLines(view);
  paintTopicStatus(view);
}

// ---------- step 2: the review ----------

/** One folder -> tag line of the rules editor. */
function drawRuleLine(list: any, rule: { folder: string; tag: string }, remove: () => void): void {
  const line = list.createDiv({ cls: 'wh-tag-rule lp-win-row' });
  const folder = line.createEl('input', {
    cls: 'wh-tag-rule-folder lp-win-field',
    attr: { type: 'text', 'aria-label': 'Folder' }
  });
  folder.value = rule.folder;
  folder.addEventListener('input', () => Object.assign(rule, { folder: folder.value }));
  const tag = line.createEl('input', {
    cls: 'wh-tag-rule-tag lp-win-field',
    attr: { type: 'text', 'aria-label': 'Tag' }
  });
  tag.value = rule.tag;
  tag.addEventListener('input', () => Object.assign(rule, { tag: tag.value }));
  line.createEl('button', { cls: 'wh-tag-rule-remove lp-win-btn', text: 'Remove' }).addEventListener('click', remove);
}

/** The rules editor (a type tag for a note with no tag at all), a card shown when "Folder rules" is picked. */
function drawRulesEditor(parent: any, job: any): any {
  const card = parent.createDiv({ cls: 'wh-tag-rules lp-win-card lp-tag-rules' });
  card.createDiv({ cls: 'lp-win-card-title', text: 'Folder rules' });
  card.createDiv({ cls: 'lp-win-hint', text: 'A type tag for notes with no tag at all (folder → tag).' });
  const list = card.createDiv({ cls: 'wh-tag-rule-list lp-win-rows' });
  const draft: { folder: string; tag: string }[] = job.rules.map((rule: any) => ({ ...rule }));
  const draw = () => {
    list.empty();
    draft.forEach((rule, index) =>
      drawRuleLine(list, rule, () => {
        draft.splice(index, 1);
        draw();
      })
    );
  };
  draw();
  const failed = card.createDiv({ cls: 'wh-tag-rule-status lp-win-hint' });
  const buttons = card.createDiv({ cls: 'wh-tag-rule-buttons lp-win-acts' });
  const save = buttons.createEl('button', {
    cls: 'wh-tag-rule-save lp-win-btn lp-win-solid',
    text: 'Save rules and look again'
  });
  save.addEventListener('click', async () => {
    try {
      await job.saveRules(draft);
    } catch (error) {
      console.error('Loom: tag rules save failed', error);
      failed.setText(SAVE_FAILED_LINE);
      return;
    }
    failed.setText('');
    job.assign();
  });
  buttons
    .createEl('button', { cls: 'wh-tag-rule-add lp-win-btn', text: 'Add a rule' })
    .addEventListener('click', () => {
      draft.push({ folder: '', tag: '' });
      draw();
    });
  return card;
}

/** The status line (no count) and the Ollama-down line, and each card's hint of where its tags came from. */
function paintStatus(view: View): void {
  if (!view.leftEl) return;
  const isEmptyLoad = view.isLoading && !view.rows.length;
  view.leftEl.setText(isEmptyLoad ? 'Looking at your notes…' : getLeftLine(getTagsLeft(view.rows), view.isLoading));
  view.downEl.setText(view.isDown ? getWordsOf(view.job).tagDown : '');
  for (const hint of view.hints) hint.el.setText(getSourceLine(hint.rows, getWordsOf(view.job)));
}

/** Approve is on only for a note still waiting that has at least one tag. */
function syncButtons(row: Row, cell: Cell): void {
  Object.assign(cell.approve, { disabled: row.status !== 'pending' || !row.tags.length });
  Object.assign(cell.skip, { disabled: row.status === 'approved' });
  Object.assign(cell.box, { disabled: row.status === 'approved' });
}

function paintCell(row: Row, cell: Cell): void {
  const shown = row.tags.join(', ');
  Object.assign(cell, { shown });
  Object.assign(cell.box, { value: shown });
  cell.source.setText(row.status === 'approved' ? 'tagged' : '');
  cell.skip.setText(row.status === 'skipped' ? 'Undo skip' : 'Skip');
  cell.line.toggleClass('is-approved', row.status === 'approved');
  cell.line.toggleClass('is-skipped', row.status === 'skipped');
  Object.assign(cell.line.style, { opacity: row.status === 'pending' ? '1' : '0.55' });
  syncButtons(row, cell);
}

/** Writes one note's approved tags (the box is read first, so an edit counts). */
async function approveRow(view: View, row: Row): Promise<void> {
  const cell = view.cells.get(row.path);
  Object.assign(row, { tags: getNormalTags(cell ? cell.box.value : row.tags) });
  if (row.status !== 'pending' || !row.tags.length) return;
  if (!(await view.job.approve(row.path, row.tags))) {
    if (cell) cell.source.setText('could not write this one');
    return;
  }
  Object.assign(row, { status: 'approved' });
  if (cell) paintCell(row, cell);
  paintStatus(view);
}

/** The row's controls: title (opens the note), tag field, Approve (outline) and a round "…" holding Skip. */
function makeCell(parent: any, row: Row, hooks: { openNote: () => void; skip: () => void }): Cell {
  const line = parent.createDiv({ cls: 'wh-tag-row lp-win-row lp-tag-row' });
  const name = line.createDiv({ cls: 'lp-tag-name' });
  const title = name.createSpan({
    cls: 'wh-tag-title lp-tag-title mod-clickable',
    text: row.title,
    attr: { title: row.path }
  });
  title.addEventListener('click', hooks.openNote);
  const source = name.createSpan({ cls: 'wh-tag-source lp-win-hint' });
  const attr = { type: 'text', placeholder: 'add tags', 'aria-label': `Tags for ${row.title}` };
  const box = line.createEl('input', { cls: 'wh-tag-box lp-win-field', attr });
  const approve = line.createEl('button', { cls: 'wh-tag-approve lp-win-btn', text: 'Approve' });
  const more = drawMoreMenu(line, [{ label: 'Skip', cls: 'wh-tag-skip', run: hooks.skip }]);
  return { line, box, source, approve, skip: more.items[0], shown: '' };
}

function paintRow(view: View, parent: any, row: Row): void {
  const toggleSkip = () => {
    Object.assign(row, { status: row.status === 'skipped' ? 'pending' : 'skipped' });
    paintCell(row, cell);
    paintStatus(view);
  };
  const cell = makeCell(parent, row, { openNote: () => view.job.openNote(row.path), skip: toggleSkip });
  view.cells.set(row.path, cell);
  cell.box.addEventListener('input', () => {
    Object.assign(row, { tags: getNormalTags(cell.box.value) });
    syncButtons(row, cell);
  });
  cell.approve.addEventListener('click', () => approveRow(view, row));
  paintCell(row, cell);
}

/** One card per topic: its name, three rows then "See all", where the tags came from, and Approve all (the solid). */
function paintGroup(view: View, group: { topic: string; rows: Row[] }): void {
  const card = view.listEl.createDiv({ cls: 'wh-tag-group lp-win-card' });
  card.createDiv({ cls: 'wh-tag-group-title lp-win-card-title', text: group.topic });
  const rows = card.createDiv({ cls: 'lp-win-rows' });
  const isFull = view.openGroups.has(group.topic) || group.rows.length <= SHOWN_ROWS;
  for (const row of isFull ? group.rows : group.rows.slice(0, SHOWN_ROWS)) paintRow(view, rows, row);
  if (!isFull) {
    drawSeeAll(rows, 'wh-tag-all', () => {
      view.openGroups.add(group.topic);
      paintList(view);
    });
  }
  const hint = card.createDiv({ cls: 'wh-tag-source-line lp-win-hint' });
  view.hints.push({ el: hint, rows: group.rows });
  const acts = card.createDiv({ cls: 'lp-win-acts' });
  const approveAll = acts.createEl('button', {
    cls: 'wh-tag-approve-group lp-win-btn lp-win-solid',
    text: 'Approve all in this topic'
  });
  approveAll.addEventListener('click', async () => {
    for (const row of group.rows) if (row.status === 'pending' && row.tags.length) await approveRow(view, row);
  });
}

function paintList(view: View): void {
  if (!view.listEl) return;
  view.listEl.empty();
  view.cells.clear();
  view.hints.splice(0);
  if (!view.rows.length && !view.isLoading) {
    view.listEl.createDiv({ cls: 'wh-tag-none lp-win-hint', text: 'Every note already has a topic.' });
    return;
  }
  for (const group of getTopicGroups(view.rows, view.topics)) paintGroup(view, group);
  paintStatus(view);
}

/** The foot: "← Topic list" (outline) and the round "…" with Folder rules and Look again. */
function drawReviewFoot(view: View, rules: any): void {
  const foot = view.bodyEl.createDiv({ cls: 'wh-tag-foot lp-win-foot lp-win-acts' });
  const back = foot.createEl('button', { cls: 'wh-tag-back lp-win-btn', text: '← Topic list' });
  back.addEventListener('click', () => view.job.showTopicStep());
  let isRulesOpen = false;
  const toggleRules = () => rules.toggleClass('is-open', (isRulesOpen = !isRulesOpen));
  drawMoreMenu(foot, [
    { label: 'Folder rules', cls: 'wh-tag-rules-open', run: toggleRules },
    { label: 'Look again', cls: 'wh-tag-again', run: () => view.job.assign() }
  ]);
}

function paintReviewStep(view: View): void {
  const { bodyEl } = view;
  bodyEl.empty();
  view.cells.clear();
  bodyEl.createDiv({
    cls: 'wh-tag-intro lp-win-sub',
    text: 'Nothing is written until you approve a note. Edit the tags first if they are wrong.'
  });
  Object.assign(view, { leftEl: bodyEl.createDiv({ cls: 'wh-tag-left lp-tag-status lp-win-hint' }) });
  Object.assign(view, { downEl: bodyEl.createDiv({ cls: 'wh-tag-down lp-tag-status lp-win-hint' }) });
  Object.assign(view, { listEl: bodyEl.createDiv({ cls: 'wh-tag-list lp-tag-list' }) });
  const rules = drawRulesEditor(bodyEl, view.job);
  drawReviewFoot(view, rules);
  paintList(view);
  paintStatus(view);
}

function paintStep(view: View): void {
  if (view.stage === 'topics') paintTopicStep(view);
  else paintReviewStep(view);
}

/** A row got its model tags: update just that row, so a box someone is typing in is not redrawn. */
function touchRow(view: View, row: Row): void {
  const cell = view.cells.get(row.path);
  const isTyping = !!cell && cell.box === document.activeElement && cell.box.value !== cell.shown;
  if (cell && !isTyping) paintCell(row, cell);
  paintStatus(view);
}

const EL_NAMES = ['bodyEl', 'leftEl', 'downEl', 'listEl', 'topicStatusEl', 'topicListEl', 'approveTopicsEl'];
/** The window's state at the start: step 1, no rows; the job is wrapped so "← Topic list" can come back to step 1. */
function getStartView(job: any, showTopicStep: () => void): View {
  const wired = Object.create(job, { showTopicStep: { value: showTopicStep } });
  const view = { job: wired, stage: 'topics', draft: [], topics: [], rows: [], isLoading: false, isDown: false };
  const state = { progress: '', isTopicListFull: false, openGroups: new Set(), cells: new Map(), hints: [] };
  return Object.assign(view, state, getBlankEls()) as View;
}
const getBlankEls = () => Object.fromEntries(EL_NAMES.map((name) => [name, null]));

/** The window's classes (Home's sheet), its name and the body the steps are painted into. */
function drawWindowFrame(modal: any): any {
  modal.modalEl.addClass('wh-tag-backfill');
  markWindowLook(modal.modalEl, ['lp-win-sheet', 'lp-tag-backfill']);
  modal.titleEl.setText('Tag notes by topic');
  return modal.contentEl.createDiv({ cls: 'wh-tag-body' });
}

/** @param {any} Modal Obsidian's Modal class */
function makeTagBackfillModalOf(Modal: any) {
  return class TagBackfillModal extends Modal {
    view: View;
    constructor(app: any, job: any) {
      super(app);
      this.view = getStartView(job, () => this.showTopics(this.view.topics));
    }
    onOpen() {
      this.view.bodyEl = drawWindowFrame(this);
      paintStep(this.view);
    }
    onClose() {
      this.contentEl.empty();
    }
    /** Step 1 with this list (the draft); isLoading while the notes are being read. */
    showTopics(topics: string[], isLoading = false) {
      const state = { stage: 'topics', draft: [...topics], topics, isLoading, isDown: false, progress: '' };
      Object.assign(this.view, state, { isTopicListFull: false });
      if (this.view.bodyEl) paintStep(this.view);
    }
    markReading() {
      Object.assign(this.view, { isLoading: true, isDown: false, progress: '' });
      paintTopicStatus(this.view);
    }
    setProgress(done: number, total: number) {
      Object.assign(this.view, { progress: `Reading your notes… ${done} of ${total}`, isLoading: true });
      paintTopicStatus(this.view);
    }
    setTopics(topics: string[]) {
      Object.assign(this.view, { draft: [...topics], isLoading: false });
      paintTopicLines(this.view);
      paintTopicStatus(this.view);
    }
    markTopicsDown() {
      Object.assign(this.view, { isDown: true, isLoading: false });
      paintTopicStatus(this.view);
    }
    showLoading() {
      Object.assign(this.view, { stage: 'review', rows: [], isLoading: true, isDown: false });
      this.view.openGroups.clear();
      if (this.view.bodyEl) paintStep(this.view);
    }
    setRows(rows: Row[]) {
      Object.assign(this.view, { rows });
      paintList(this.view);
      paintStatus(this.view);
    }
    markDown() {
      Object.assign(this.view, { isDown: true });
      paintStatus(this.view);
    }
    markDone() {
      Object.assign(this.view, { isLoading: false });
      if (!this.view.rows.length) paintList(this.view); // "Every note already has a topic."
      paintStatus(this.view);
    }
    touch(row: Row) {
      touchRow(this.view, row);
    }
  };
}

if (typeof module !== 'undefined') module.exports = { makeTagBackfillModalOf, getTagsLeft, getLeftLine, getSourceLine };
