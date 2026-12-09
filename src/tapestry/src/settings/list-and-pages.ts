// caps: none
// Tapestry (view): a settings screen as one list that opens pages. The first page is one box of rows (name, value on
// the right, a chevron); every other page has a back link to its parent, a title, its own content and, when it has
// them, rows to its sub-pages. Pages are data handed in; nothing here knows what a page holds.
//   Page = { id, title, rowTitle?, getValue?, getNote?, draw?(body), drawAfter?(body), drawSide?(side), children? }
// rowTitle is the name on the page's row when it differs from its heading; drawAfter draws under the rows of the
// sub-pages; drawSide fills the picture column (above the page on a narrow pane; only the Colours page has one). A
// page with hasOwnRows lays out the rows of its sub-pages itself (draw is handed the way to open one, and drawPageRow
// draws a row): no box is drawn.
// The back link sits in a bar that stays at the top while the page scrolls, so it is always in reach.
// Tested in Node: tapestry/test/settings/list-and-pages.test.js (CSS: list-and-pages.css).
const { getTrail } = require('./page-stack.ts');

type Page = {
  id: string;
  title: string;
  rowTitle?: string;
  getValue?: () => string;
  getNote?: () => string;
  draw?: (body: any, open: (id: string) => void) => void;
  hasOwnRows?: boolean;
  drawAfter?: (body: any) => void;
  drawSide?: (side: any) => void;
  children?: Page[];
};
type Frame = { root: Page; stack: string[]; onOpen: (id: string) => void; onBack: () => void };

const CHEVRON = '›';
const BACK_MARK = '‹';
const PARENT_STEP = 2;

/** One row in a box that opens a sub-page: its name, its value on the right, a chevron. */
function drawPageRow(box: any, child: Page, onOpen: (id: string) => void): any {
  const row = box.createEl('button', {
    cls: 'wh-pg-row',
    attr: { type: 'button', 'data-k': 'pg-row-' + child.id }
  });
  row.createSpan({ cls: 'wh-pg-name', text: child.rowTitle || child.title });
  row.createSpan({ cls: 'wh-pg-value', text: child.getValue ? child.getValue() : '' });
  row.createSpan({ cls: 'wh-pg-go', text: CHEVRON, attr: { 'aria-hidden': 'true' } });
  row.addEventListener('click', () => onOpen(child.id));
  return row;
}

/** The box of rows that open the page's sub-pages. */
function drawRows(parent: any, page: Page, onOpen: (id: string) => void): void {
  const box = parent.createDiv({ cls: 'wh-pg-box' });
  for (const child of page.children || []) drawPageRow(box, child, onOpen);
}

/** The bar with the back link, on every page but the first. */
function drawBar(container: any, parent: Page | null, onBack: () => void): void {
  if (!parent) return;
  const backBar = container.createDiv({ cls: 'wh-pg-bar' });
  const back = backBar.createEl('button', {
    cls: 'wh-pg-back',
    text: BACK_MARK + ' ' + parent.title,
    attr: { type: 'button', 'data-k': 'pg-back', 'aria-label': 'Back to ' + parent.title }
  });
  back.addEventListener('click', onBack);
}

/** Draws the open page of the stack into the container (the caller empties it first).
 *  @returns the page's title element (the caller gives it focus) */
function drawListAndPages(container: any, frame: Frame): any {
  const trail = getTrail(frame.root, frame.stack);
  const page = trail[trail.length - 1];
  const parent = trail.length > 1 ? trail[trail.length - PARENT_STEP] : null;
  drawBar(container, parent, frame.onBack);
  // (a div, not an h1: Obsidian's own settings styles hide a heading element directly in a settings tab)
  const title = container.createDiv({
    cls: 'wh-pg-title',
    text: page.title,
    attr: { role: 'heading', 'aria-level': '1', tabindex: '-1' }
  });
  // (tabindex -1: the title can be given focus when the page opens, but it is not a tab stop)
  const grid = container.createDiv({
    cls: 'wh-pg-grid' + (page.drawSide ? ' has-side' : ''),
    attr: { 'data-page': page.id }
  });
  drawContent(grid, page, frame);
  return title;
}

/** Draws what the page holds into its grid: the main column and, when it has one, the picture column. */
function drawContent(grid: any, page: Page, frame: Frame): void {
  const main = grid.createDiv({ cls: 'wh-pg-main' });
  if (page.draw) page.draw(main, frame.onOpen);
  if (page.children && page.children.length && !page.hasOwnRows) drawRows(main, page, frame.onOpen);
  if (page.drawAfter) page.drawAfter(main);
  if (page.getNote) main.createDiv({ cls: 'wh-pg-note', text: page.getNote() });
  if (page.drawSide) page.drawSide(grid.createDiv({ cls: 'wh-pg-side' }));
}

/** @returns the direct children of the element that carry the class */
function getKids(parent: any, cls: string): any[] {
  return Array.from(parent.children || []).filter((kid: any) => kid.hasClass && kid.hasClass(cls));
}

/** A page that is only its box of rows: the rows stay and their values and the note change where they stand. */
function updateRowsInPlace(grid: any, page: Page): boolean {
  const main = getKids(grid, 'wh-pg-main')[0];
  const box = main && getKids(main, 'wh-pg-box')[0];
  const rows = box ? getKids(box, 'wh-pg-row') : [];
  const kids = page.children || [];
  if (rows.length !== kids.length) return false;
  kids.forEach((child, index) => {
    const name = getKids(rows[index], 'wh-pg-name')[0];
    if (name) name.setText(child.rowTitle || child.title);
    const value = getKids(rows[index], 'wh-pg-value')[0];
    if (value) value.setText(child.getValue ? child.getValue() : '');
  });
  const note = getKids(main, 'wh-pg-note')[0];
  if (note && page.getNote) note.setText(page.getNote());
  return true;
}

/** Draws the open page again where it stands: the back bar and the title stay, and only the page's content is drawn
 *  again (a page that is only its rows updates their values and keeps the rows themselves).
 *  @returns false, with nothing changed, when the container does not hold this page (the caller draws it whole) */
function refreshPage(container: any, frame: Frame): boolean {
  const trail = getTrail(frame.root, frame.stack);
  const page = trail[trail.length - 1];
  const hasBar = trail.length > 1;
  const grid = getKids(container, 'wh-pg-grid')[0];
  const title = getKids(container, 'wh-pg-title')[0];
  const isSame =
    !!grid &&
    !!title &&
    grid.getAttribute('data-page') === page.id &&
    getKids(container, 'wh-pg-bar').length === (hasBar ? 1 : 0);
  if (!isSame) return false;
  title.setText(page.title);
  if (!page.draw && !page.drawAfter && !page.drawSide && !page.hasOwnRows && updateRowsInPlace(grid, page)) return true;
  grid.empty();
  grid.toggleClass('has-side', !!page.drawSide);
  drawContent(grid, page, frame);
  return true;
}

if (typeof module !== 'undefined') module.exports = { drawListAndPages, drawPageRow, refreshPage };
