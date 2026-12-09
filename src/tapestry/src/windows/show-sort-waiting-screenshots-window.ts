// caps: none
// "Sort old screenshots" (fix 7.3; the approved mock design-pack/intake/sort-old-screenshots.html, layout B): one
// page of rows for the hundreds of old screenshots waiting. Each row has its guess filled in (kind, up to two topics);
// the user changes what is wrong, then "File these" does what every row says (File / Trash / Skip) and "A few more"
// deals the next rows under these. A row with no kind and no topic cannot be filed and starts on Skip. No number is
// drawn anywhere. Closing the window files nothing. The state is shuttle's SortBatchPage; this file draws it.
// makeSortWaitingScreenshotsModalOf(Modal) -> class SortWaitingScreenshotsModal(app, job): Obsidian's Modal comes in so
//   this file stays Node-testable. job = { kinds, topics, loadBatch(dealtHashes) -> Promise<items>,
//   fileRows(answers) -> Promise, getNameHelpers?(row) -> { titleGuess, nameGuess?, findPeople } (the review window's
//   name field: a row of kind event, person or project shows the Title / Name field and, for two matching people, the
//   chips; File these skips a row that still needs a chip) };
//   The YouTube likes review page uses this window too: its job adds title, intro, rowModel (shuttle
//   youtube-review-rows), drawRow (draw-like-row) and modalClass.
//   item = { hash, body, guess?: Promise<{ kind, topics } | null> }.
// Tested in Node (test/windows/show-sort-waiting-screenshots-window.test.js).
const rowModel = require('../../../shuttle/src/home/sort-batch-rows.ts');
const { SortBatchPage } = require('../../../shuttle/src/home/sort-batch-page.ts');
const { drawBatchRow, getKindLabel } = require('./draw-sort-batch-row.ts');
const { makeNameField, NAMED_KINDS } = require('./show-screenshot-name-field.ts');
const { markWindowLook } = require('./mark-window-look.ts');

const TITLE = 'Sort old screenshots';
const FILED = 'Those are filed.';
const MENU_GAP = 4;

/** The user's Home palette (set on the Home root) and the Obsidian light/dark choice, so the page matches the look. */
function markLook(modalEl: any, extraClass?: string): void {
  markWindowLook(modalEl, ['lp-sort-batch-modal', 'lp-shot-review', extraClass]);
}

/** Kinds: all of them. Topics: the approved ones this row does not have yet. */
const getMenuNames = (type: string, job: any, row: any): string[] =>
  type === 'kind' ? job.kinds : (job.topics || []).filter((name: string) => !row.topics.includes(name));

/** Puts the list just under its chip (the card is the positioned parent). */
function placeMenu(list: any, anchor: any): void {
  const left = anchor ? anchor.offsetLeft : 0;
  const top = anchor ? anchor.offsetTop + anchor.offsetHeight : 0;
  Object.assign(list.style, { left: `${left || 0}px`, top: `${(top || 0) + MENU_GAP}px` });
}

/** The kind list or the topic list, open under its chip. */
function drawMenu(setup: { page: any; job: any; row: any; drawn: any }): void {
  const { page, job, row, drawn } = setup;
  const type = page.menu.type;
  const list = drawn.card.createDiv({ cls: 'lp-batch-menu' + (type === 'topic' ? ' lp-batch-grid' : '') });
  placeMenu(list, type === 'kind' ? drawn.kindChip : drawn.addChip);
  for (const name of getMenuNames(type, job, row)) {
    const pick = list.createEl('button', { cls: 'lp-batch-item', text: type === 'kind' ? getKindLabel(name) : name });
    const model = job.rowModel || rowModel;
    const change = type === 'kind' ? model.setRowKind : model.addRowTopic;
    pick.addEventListener('click', () => page.changeRow(row.hash, (old: any) => change(old, name)));
  }
}

/** The row's name field (made once, then kept across redraws); none when the job gives no helpers. */
function getRowField(setup: { page: any; job: any; fields: Map<string, any>; holder: any }, row: any) {
  const { page, job, fields, holder } = setup;
  if (!job.getNameHelpers || !NAMED_KINDS.includes(row.kind)) return fields.get(row.hash);
  if (!fields.has(row.hash)) {
    const link = {
      getKind: () => (page.rows.find((found: any) => found.hash === row.hash) || row).kind,
      isOpen: () => page.isOpen,
      changed: () => page.onChange()
    };
    fields.set(row.hash, makeNameField(holder, job.getNameHelpers(row), link));
  }
  return fields.get(row.hash);
}

function drawRows(parent: any, setup: { page: any; job: any; fields: Map<string, any>; holder: any }): void {
  const { page, job } = setup;
  const drawRow = job.drawRow || drawBatchRow;
  const model = job.rowModel || rowModel;
  for (const row of page.rows) {
    const field = getRowField(setup, row);
    if (field) field.update();
    const isNamed = !!field && NAMED_KINDS.includes(row.kind);
    const drawn = drawRow(parent, row, {
      nameRow: isNamed ? field.row : undefined,
      isBlocked: isNamed && field.isBlocking(),
      kind: () => page.toggleMenu(row.hash, 'kind'),
      addTopic: () => page.toggleMenu(row.hash, 'topic'),
      removeTopic: (name: string) => page.changeRow(row.hash, (old: any) => model.removeRowTopic(old, name)),
      choose: (choice: string) => page.changeRow(row.hash, (old: any) => model.setRowChoice(old, choice)),
      owner: page
    });
    if (page.menu && page.menu.hash === row.hash) drawMenu({ page, job, row, drawn });
  }
  if (page.isFiled) parent.createDiv({ cls: 'lp-batch-done', text: FILED });
}

function drawFoot(parent: any, page: any): void {
  const foot = parent.createDiv({ cls: 'lp-batch-foot' });
  if (page.rows.length) {
    const file = foot.createEl('button', { cls: 'lp-batch-btn lp-batch-file', text: 'File these' });
    file.addEventListener('click', () => page.applyAnswers());
  }
  const more = foot.createEl('button', { cls: 'lp-batch-btn lp-batch-more', text: 'A few more' });
  more.addEventListener('click', () => page.addMoreRows());
}

/** @param {any} Modal Obsidian's Modal class */
function makeSortWaitingScreenshotsModalOf(Modal: any) {
  return class SortWaitingScreenshotsModal extends Modal {
    job: any;
    page: any;
    rowsEl: any;
    holder: any;
    fields = new Map<string, any>();
    constructor(app: any, job: any) {
      super(app);
      this.job = job;
    }
    onOpen() {
      this.page = new SortBatchPage(this.job, () => this.draw());
      this.holder = this.contentEl.createDiv();
      this.page.getExtra = (hash: string) => this.getExtra(hash);
      markLook(this.modalEl, this.job.modalClass);
      this.titleEl.setText('');
      this.draw();
      void this.page.addMoreRows();
    }
    onClose() {
      this.page.close();
      this.contentEl.empty();
    }
    /** The name field's answer for one row (only while its kind is named), and whether a chip must be tapped. */
    getExtra(hash: string) {
      const field = this.fields.get(hash);
      const row = this.page.rows.find((found: any) => found.hash === hash);
      if (!field || !row || !NAMED_KINDS.includes(row.kind)) return {};
      return { ...field.getAnswer(), isBlocked: field.isBlocking() };
    }
    draw() {
      const scroll = this.rowsEl ? this.rowsEl.scrollTop : 0;
      const active = typeof document !== 'undefined' ? (document.activeElement as any) : null;
      this.contentEl.empty();
      const sheet = this.contentEl.createDiv({ cls: 'lp-batch lp-batch-b' });
      const head = sheet.createDiv({ cls: 'lp-batch-head' });
      head.createDiv({ cls: 'lp-batch-title', text: this.job.title || TITLE });
      head.createDiv({ cls: 'lp-batch-sub', text: this.page.sub });
      this.rowsEl = sheet.createDiv({ cls: 'lp-batch-rows' });
      drawRows(this.rowsEl, { page: this.page, job: this.job, fields: this.fields, holder: this.holder });
      drawFoot(sheet, this.page);
      this.rowsEl.scrollTop = scroll;
      if (active && active.classList && active.classList.contains('lp-shot-name') && active.focus) active.focus();
    }
  };
}

if (typeof module !== 'undefined') module.exports = { makeSortWaitingScreenshotsModalOf };
