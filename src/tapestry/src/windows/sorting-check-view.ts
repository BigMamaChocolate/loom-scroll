// caps: none
// Sorting check window: the notes that lack a label the cards need, as an on-screen list. Nothing is written or
// copied.
// whSortingGroups(findings) -> { needed: [{ path, title, missing }], helpful: [...] } (pure; `missing` is the labels in
// words)
// whSortingCheckPaint(el, groups, open)   draws the two groups into `el`; a row click calls open(path)
// whSortingCheckModalOf(Modal) -> class SortingCheckModal(app, groups, open) Obsidian's Modal is passed in so this file
// stays Node-testable
// Tested in Node (test/sorting-check-view.test.js).

const WH_SORT_EMPTY = 'Every note has the labels the cards need.';
const WH_SORT_NOTHING_ELSE = 'Nothing else to add.';
const { getWhSortingList, getWhSortingGroups } = require('../../../shuttle/src/home/sorting-groups.ts');

function getWhSortingPaintGroup(element, { heading, rows, emptyLine }, open) {
  element.createEl('h4', { cls: 'wh-sort-head', text: heading });
  if (!rows.length) {
    element.createDiv({ cls: 'wh-sort-none', text: emptyLine });
    return;
  }
  for (const row of rows) {
    const line = element.createDiv({ cls: 'wh-sort-row mod-clickable' });
    line.createSpan({ cls: 'wh-sort-title', text: row.title });
    line.createSpan({ cls: 'wh-sort-missing', text: 'Missing: ' + row.missing });
    line.addEventListener('click', () => open(row.path));
  }
}

/** @param {any} element @param {{ needed: any[], helpful: any[] }} groups @param {(path: string) => void} open */
function checkWhSortingPaint(element, groups, open) {
  if (!groups.needed.length && !groups.helpful.length) {
    element.createDiv({ cls: 'wh-sort-none', text: WH_SORT_EMPTY });
    return;
  }
  getWhSortingPaintGroup(element, { heading: 'Needed by the cards', rows: groups.needed, emptyLine: WH_SORT_EMPTY }, open);
  getWhSortingPaintGroup(
    element,
    { heading: 'Would help the cards', rows: groups.helpful, emptyLine: WH_SORT_NOTHING_ELSE },
    open
  );
}

/** @param {any} Modal Obsidian's Modal class */
function checkWhSortingModalOf(Modal) {
  return class SortingCheckModal extends Modal {
    constructor(app, groups, open) {
      super(app);
      this.groups = groups;
      this.openNote = open;
    }
    onOpen() {
      this.modalEl.addClass('wh-sorting-modal');
      this.titleEl.setText('Sorting check');
      checkWhSortingPaint(this.contentEl, this.groups, (path) => {
        this.close();
        this.openNote(path);
      });
    }
    onClose() {
      this.contentEl.empty();
    }
  };
}

if (typeof module !== 'undefined')
  module.exports = { getWhSortingGroups, checkWhSortingPaint, checkWhSortingModalOf, getWhSortingList };
