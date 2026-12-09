// caps: none
// Tapestry (view): the Pinterest boards page of the Sources pages (one row a board, each its own page), and its
// block on the Sources page. Split out of sources-pages.ts (S2); the words and the behaviour are the same. The page
// reads and writes the same saved field as before (artBoards).
// getBoardsPage(tab, values) -> the boards sub-page; drawBoardsBlock(tab, body) -> its block on the Sources page
// Tested in Node: tapestry/test/settings/sources-boards-page.test.js.
const { getTagTable } = require('../../../shuttle/src/home/tag-accounts.ts');
const { getCleanArtBoards, MAX_BOARDS } = require('../../../shuttle/src/look/art-boards-settings.ts');
const { getBoardStatusLine } = require('../../../shuttle/src/home/board-art.ts');
const { drawHint, drawBox, drawLineRow, drawFieldRow, drawChoiceRow, drawButtons } = require('./page-controls.ts');

const NEW_BOARD = { link: '', tag: '', isOn: true };
const BOARD_LINK_PLACEHOLDER = 'pinterest.com/name/board, a public board';
const BOARD_NOT_CHECKED = 'Checked when Home next opens.';
const NEW_BOARD_NAME = 'New board';
const ANY_CARD = 'Any card';
const NOT_CHECKED_STATUS = 'not checked yet';
const ID_RADIX = 36;

/** @returns today as YYYY-MM-DD on this device's clock (what the board status line compares with) */
const getTodayText = (): string => new Date().toLocaleDateString('en-CA');

/** @returns the name of a board from its link: the last part of the address, or "New board" */
function getBoardName(link: string): string {
  const path = String(link || '').replace(/^https?:\/\/[^/]+\/?/, '');
  const parts = path.split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : NEW_BOARD_NAME;
}

/** @returns the user's own tags, in the Tags table's order */
function getBoardTagChoices(tab: any, settings: any): string[] {
  const home = tab.plugin && tab.plugin.home;
  const seen = home && typeof home.seenTags === 'function' ? home.seenTags() : [];
  return getTagTable(settings.tagAccounts, seen).map((row: { tag: string }) => row.tag);
}

function drawBoardPage(tab: any, body: any, context: { board: any; boards: any[]; tags: string[] }): void {
  const { board, boards, tags } = context;
  const settings = tab.plugin.settings;
  const change = (patch) => {
    const isPending = getPendingBoards(tab).includes(board);
    if (isPending) Object.assign(board, patch);
    tab.save({ artBoards: boards.map((each) => (each.id === board.id ? { ...each, ...patch } : each)) });
    if (isPending && board.link) dropPendingBoard(tab, board);
  };
  const box = drawBox(body);
  drawFieldRow(box, {
    label: 'Link',
    value: board.link,
    placeholder: BOARD_LINK_PLACEHOLDER,
    key: 'board-link',
    onChange: (text) => change({ link: text })
  });
  const choices = board.tag && !tags.includes(board.tag) ? [...tags, board.tag] : tags;
  drawChoiceRow(box, {
    label: 'For tag',
    choices: [{ value: '', text: ANY_CARD }, ...choices.map((tag) => ({ value: tag, text: tag }))],
    value: board.tag,
    key: 'board-tag',
    onChange: (value) => change({ tag: value })
  });
  const row = drawLineRow(box, 'Use this board');
  tab.switchBtn(row, {
    isOn: board.isOn,
    label: 'Use this board',
    key: 'board-on',
    onClick: () => change({ isOn: !board.isOn })
  });
  const status = getBoardStatusLine((settings.boardArt || {})[board.id], getTodayText());
  drawHint(body, status === NOT_CHECKED_STATUS ? BOARD_NOT_CHECKED : status.charAt(0).toUpperCase() + status.slice(1));
}

function getBoardPage(tab: any, board: any, boards: any[]) {
  const settings = tab.plugin.settings;
  const tags = getBoardTagChoices(tab, settings);
  return {
    id: 'board-' + board.id,
    title: 'Board',
    rowTitle: getBoardName(board.link),
    getValue: () => board.tag || ANY_CARD,
    draw: (body) => drawBoardPage(tab, body, { board, boards, tags }),
    drawAfter: (body) =>
      drawButtons(body, [
        {
          label: 'Remove',
          key: 'board-remove',
          onClick: () => removeBoard(tab, board, boards)
        }
      ])
  };
}

/** @returns the new boards that have no link yet; the saved list drops a row with no link, so the tab keeps them */
const pendingByTab = new WeakMap<object, any[]>();
function getPendingBoards(tab: any): any[] {
  if (!pendingByTab.has(tab)) pendingByTab.set(tab, []);
  return pendingByTab.get(tab) as any[];
}

/** Takes a board out of the waiting list (in place). */
function dropPendingBoard(tab: any, board: any): void {
  const waiting = getPendingBoards(tab);
  waiting.splice(waiting.indexOf(board), 1);
}

/** @returns the saved boards, then the new ones still waiting for a link */
function getAllBoards(tab: any): any[] {
  const saved = getCleanArtBoards(tab.plugin.settings.artBoards);
  const waiting = getPendingBoards(tab).filter((each) => !saved.some((board) => board.id === each.id));
  return [...saved, ...waiting];
}

function removeBoard(tab: any, board: any, boards: any[]): void {
  const isPending = getPendingBoards(tab).includes(board);
  if (!isPending) return tab.save({ artBoards: boards.filter((each) => each.id !== board.id) });
  dropPendingBoard(tab, board);
  tab.render();
}

/** Adds a new board with no link yet and opens its page, with the Link field in view. */
function addBlankBoard(tab: any): void {
  const boardId = 'b' + Date.now().toString(ID_RADIX);
  getPendingBoards(tab).push({ id: boardId, ...NEW_BOARD });
  tab.openPage('board-' + boardId); // draws the new board's page, from its top
  // (no focus: a phone keyboard must not pop up)
  tab.containerEl.querySelector('[data-k="board-link"]')?.scrollIntoView?.({ block: 'nearest' });
}

/** The boards block of the Sources page: its line, a link field and Add a board, which makes the board at once. */
function drawBoardsBlock(tab: any, body: any): void {
  drawHint(body, 'Pictures from a public board become card art.');
  if (getAllBoards(tab).length >= MAX_BOARDS) return;
  const field = drawFieldRow(drawBox(body), {
    label: 'Link',
    value: '',
    placeholder: BOARD_LINK_PLACEHOLDER,
    key: 'board-link',
    onChange: () => undefined
  });
  const add = () => {
    const link = String(field.value || '').trim();
    // (nothing pasted: the Add a board page opens, as it does today)
    const saved = getCleanArtBoards(tab.plugin.settings.artBoards);
    const made = { id: 'b' + Date.now().toString(ID_RADIX), ...NEW_BOARD, link };
    return link ? tab.save({ artBoards: [...saved, made] }) : addBlankBoard(tab);
  };
  drawButtons(body, [{ label: 'Add a board', key: 'board-add', onClick: add }]);
}

function getBoardsPage(tab: any, values: any) {
  const boards = getAllBoards(tab);
  return {
    id: 'boards',
    title: 'Pinterest boards',
    getValue: () => values.boards,
    drawAfter: (body) => {
      if (boards.length >= MAX_BOARDS) return;
      drawButtons(body, [{ label: 'Add a board', key: 'board-add', onClick: () => addBlankBoard(tab) }]);
    },
    children: boards.map((board) => getBoardPage(tab, board, boards))
  };
}

/** @returns "2 boards", "1 board", or '' for none */
function getBoardsText(count: number): string {
  if (!count) return '';
  return count + (count === 1 ? ' board' : ' boards');
}

/** @returns the boards row's words: how many are saved, or '' in a build without boards */
function getBoardsRowValue(facts: any): string {
  return facts.hasBoards ? getBoardsText(getCleanArtBoards(facts.settings.artBoards).length) : '';
}

/** This source as one record: the Sources page loops over these (sources-pages.ts). */
const SOURCE_PAGE = {
  id: 'boards',
  isOn: (plugin: any) => typeof plugin.checkBoardArt === 'function',
  getPage: getBoardsPage,
  drawBlock: drawBoardsBlock,
  getFacts: (plugin: any) => ({ hasBoards: typeof plugin.checkBoardArt === 'function' }),
  getRowValue: getBoardsRowValue,
  getSourcesWord: getBoardsRowValue
};

if (typeof module !== 'undefined') module.exports = { getBoardsPage, drawBoardsBlock, SOURCE_PAGE };
