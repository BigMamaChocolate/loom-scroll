// caps: none
// Tapestry (view): the What is happening page of Behind the scenes: the filing board (its line, Search and Add a quick
// note, what waits in the inbox, what was filed lately, the log of the last run or check, the file buttons and the
// maintenance rows). Buttons sit side by side in one right-aligned line, never stacked; the four maintenance jobs are
// plain tap rows, not buttons. While Behind the scenes is off the page says so in one line and draws no board; while
// the AI is Off the board's line is the one Off line. The board's data comes from plugin.getAtomicBoard();
// plugin.boardRedraw draws it again while the page is on screen.
// Tested in Node: tapestry/test/settings/engine-happening-page.test.js.
const { Setting } = require('obsidian');
const { WH_EN, AddNoteModal } = require('./engine-board.ts');
const { drawHint, drawButtons, drawTapRows } = require('./page-controls.ts');
const { getEngineNotice } = require('./engine-state.ts');

const HINT = 'What is being filed and found.';
const SHOWN = 3; // names listed before "and N more"

/** A section heading: Obsidian's own heading row, in sentence case. */
function drawHeading(parent: any, text: string): void {
  new Setting(parent).setName(text).setHeading();
}

/** A titled section with a list of lines (at most SHOWN, then "and N more"); nothing when the list is empty. */
function drawList(parent: any, spec: { title: string; lines: string[]; onPick?: (index: number) => void }): void {
  const { title, lines, onPick } = spec;
  if (!lines.length) return;
  const section = parent.createDiv({ cls: WH_EN + '-section' });
  drawHeading(section, title);
  const list = section.createEl('ul', { cls: WH_EN + '-list' });
  lines.slice(0, SHOWN).forEach((line, index) => {
    if (!onPick) {
      list.createEl('li', { text: line });
      return;
    }
    const item = list.createEl('li');
    const pick = item.createEl('button', { cls: WH_EN + '-pick', text: line });
    pick.addEventListener('click', () => onPick(index));
  });
  if (lines.length > SHOWN) {
    const more = onPick ? WH_EN + '-pick-more' : '';
    list.createEl('li', { cls: `${WH_EN}-hint ${more}`.trim(), text: `and ${lines.length - SHOWN} more` });
  }
}

/** One Activity entry: its first line, the "Linked to:" lines under it, and the indented lines that go in Details. */
type LogEntry = { line: string; linked: string[]; details: string[] };

function getLogEntries(log: string[]): LogEntry[] {
  const entries: LogEntry[] = [];
  for (const line of log) {
    const last = entries[entries.length - 1];
    if (/^why:/.test(line)) continue;
    if (/^\s/.test(line)) {
      if (last) last.details.push(line.trim());
      else entries.push({ line: '', linked: [], details: [line.trim()] }); // no main line yet: only Details shows
    } else if (/^Linked to:/.test(line) && last) last.linked.push(line);
    else entries.push({ line, linked: [], details: [] });
  }
  return entries;
}

/**
 * The Activity log: each entry (a main line with its "Linked to:" lines) is one item (SHOWN, then "and N more"); the
 * indented lines of the entry (the score, what was added, why) go in its one closed Details row.
 */
function drawActivity(parent: any, log: string[]): void {
  const entries = getLogEntries(log);
  if (!entries.length) return;
  const section = parent.createDiv({ cls: WH_EN + '-section' });
  drawHeading(section, 'Activity');
  const list = section.createEl('ul', { cls: WH_EN + '-list' });
  for (const entry of entries.slice(0, SHOWN)) {
    const item = list.createEl('li', entry.line ? { text: entry.line } : {});
    for (const linked of entry.linked) item.createDiv({ text: linked });
    if (!entry.details.length) continue;
    const fold = item.createEl('details', { cls: `${WH_EN}-more ${WH_EN}-hint` });
    fold.createEl('summary', { text: 'Details' });
    for (const detail of entry.details) fold.createDiv({ text: detail });
  }
  if (entries.length > SHOWN) list.createEl('li', { cls: WH_EN + '-hint', text: `and ${entries.length - SHOWN} more` });
}

/** The top of the board: its line, then Search and Add a quick note. */
function drawHead(dash: any, plugin: any, board: any): void {
  const head = dash.createDiv({ cls: WH_EN + '-head' });
  head.createSpan({ cls: `${WH_EN}-dot ${WH_EN}-dot-${board.isOn ? 'ok' : 'idle'}` });
  head.createSpan({ cls: WH_EN + '-state', text: board.isOn ? 'On' : 'Off' });
  head.createSpan({ cls: WH_EN + '-head-text', text: board.headline });
  drawButtons(dash, [
    {
      label: 'Search your notes',
      isSolid: true, // (the page's one solid button, as it was)
      key: 'happening-search',
      onClick: () => plugin.openEngineSearch()
    },
    { label: 'Add a quick note', key: 'happening-add', onClick: () => new AddNoteModal(plugin.app, plugin).open() }
  ]);
}

/** The inbox: what waits, and the two buttons that act on it. */
function drawInbox(dash: any, plugin: any, board: any): void {
  drawList(dash, { title: 'Inbox', lines: board.waiting });
  if (!board.waiting.length) return; // nothing to file: no buttons to press
  drawButtons(dash, [
    { label: 'File these now', key: 'happening-file', onClick: () => plugin.job('process') },
    { label: 'Preview without saving', key: 'happening-preview', onClick: () => plugin.job('preview') }
  ]);
}

/** The whole board, drawn from the plugin's data. */
function drawBoard(dash: any, plugin: any): void {
  const board = plugin.getAtomicBoard();
  dash.empty();
  drawHead(dash, plugin, board);
  drawInbox(dash, plugin, board);
  const recent = board.recent.map((item) => `${item.name}: ${item.count} ${item.count === 1 ? 'idea' : 'ideas'}`);
  drawList(dash, {
    title: 'Filed lately',
    lines: recent,
    onPick: (index) => plugin.openNote(board.recent[index].name)
  });
  drawActivity(dash, board.log);
  drawHeading(dash, 'Maintenance');
  drawTapRows(
    dash,
    board.buttons.map((job) => ({ label: job.label, key: 'maintenance-' + job.id, onTap: () => plugin.job(job.id) }))
  );
}

/** @returns the What is happening page for the engine's state ('off', 'on' or 'running') */
function getHappeningPage(tab: any, state: string) {
  return {
    id: 'happening',
    title: 'What is happening',
    draw: (body) => {
      const plugin = tab.plugin;
      const notice = getEngineNotice(state, 'happening');
      if (notice) {
        drawHint(body, notice);
        return;
      }
      drawHint(body, HINT);
      const dash = body.createDiv({ cls: WH_EN + '-dash wh-pg-board' });
      drawBoard(dash, plugin);
      plugin.boardRedraw = () => {
        if (dash.isConnected) drawBoard(dash, plugin);
      };
      if (typeof plugin.lookAtInbox === 'function') plugin.lookAtInbox().then(() => plugin.paint());
    }
  };
}

if (typeof module !== 'undefined') module.exports = { getHappeningPage };
