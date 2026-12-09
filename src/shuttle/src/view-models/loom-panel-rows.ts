// caps: none
// Shuttle view model (loom-panel-rows): the Loom side panel's grouped rows, from the registered command table and the
// waiting counts. The table is the plugin's own (every addCommand), so a new command shows up by itself.

type Command = { id: string; name: string; isDesktopOnly?: boolean };
type Counts = { [id: string]: number };
type Row = { id: string; name: string; hasDot: boolean };
type Group = { title: string; isQuiet: boolean; rows: Row[]; rest: Row[] };

// The approved groups, in order; a row follows its place in `ids`.
const SETS = [
  {
    title: 'Home & capture',
    ids: ['open-home', 'new-scratch-note', 'promote-scratch', 'tag-notes-by-topic', 'engine-search']
  },
  { title: 'Screenshots', ids: ['bring-in-screenshots', 'sort-old-screenshots'] },
  { title: 'YouTube likes', ids: ['review-new-likes', 'import-old-likes'] }
];
const UNDO_PREFIX = 'undo-';
const SELF_TEST = 'self-test';
// Known but not rows: the panel's own opener, Sorting check, Bullets and the behind-the-scenes engine commands.
const HIDDEN = new Set([
  'open-loom-panel',
  'sorting-check',
  'open-bullets',
  'add-note',
  'engine-board',
  'file-now',
  'preview',
  'compare',
  'check-setup',
  'engine-start',
  'engine-stop'
]);
const LABELS: { [id: string]: string } = { [SELF_TEST]: 'Self-test' };

// A dot, no number and no word: the count pressures (design laws, words), the row only shows that something waits.
const getHasDot = (count: unknown): boolean => typeof count === 'number' && count > 0;
const SHOWN_ROWS = 3; // a group shows this many rows; the rest wait behind "See all"

const getForPlatform = (all: Command[], isPhone: boolean): Command[] =>
  isPhone ? all.filter((command) => !command.isDesktopOnly) : all;
const isUndo = (command: Command) => command.id.startsWith(UNDO_PREFIX);

/** The panel's groups: Home & capture, Screenshots, YouTube likes, More (anything new). A group shows three rows
 * (`rows`); any others are in `rest`, opened by "See all". A group with no command is left out. On a phone a command
 * flagged isDesktopOnly (set where it is registered) is not a row, so a group of only those goes too. */
function getLoomPanelGroups(all: Command[], counts: Counts, isPhone = false): Group[] {
  const commands = getForPlatform(all, isPhone);
  const byId = new Map(commands.map((command): [string, Command] => [command.id, command]));
  const toRow = (command: Command): Row => ({
    id: command.id,
    name: LABELS[command.id] || command.name,
    hasDot: getHasDot(counts[command.id])
  });
  const placed = new Set(SETS.flatMap((set) => set.ids));
  const make = (title: string, list: Command[]): Group => {
    const rows = list.map(toRow);
    return { title, isQuiet: false, rows: rows.slice(0, SHOWN_ROWS), rest: rows.slice(SHOWN_ROWS) };
  };
  const isOther = (command: Command) =>
    !placed.has(command.id) && !HIDDEN.has(command.id) && command.id !== SELF_TEST && !isUndo(command);
  const sets = SETS.map((set) =>
    make(
      set.title,
      set.ids.flatMap((setId) => byId.get(setId) || [])
    )
  );
  return [...sets, make('More', commands.filter(isOther))].filter((group) => group.rows.length);
}

/** The "…" menu at the panel's foot: every Undo command (a new one appears by itself), then Self-test. */
function getLoomPanelMenu(all: Command[], counts: Counts, isPhone = false): Row[] {
  const commands = getForPlatform(all, isPhone);
  const list = [...commands.filter(isUndo), ...commands.filter((command) => command.id === SELF_TEST)];
  return list.map((command) => ({
    id: command.id,
    name: LABELS[command.id] || command.name,
    hasDot: getHasDot(counts[command.id])
  }));
}

if (typeof module !== 'undefined') module.exports = { getLoomPanelGroups, getLoomPanelMenu };
