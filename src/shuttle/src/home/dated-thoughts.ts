// caps: notes-read
// Shuttle (mapping): the dated thoughts of the Scratch page, for Home's Next event card. A dated thought is a thought
// that names a day (the S3 day finder, counted from the day it was written); it never fades, and on the day it names
// the Next event card shows its words. The page is read here, off the draw, and kept on plugin.datedThoughts as
// [{ text, date }] (date = the day named, YYYY-MM-DD) because the mappers are not allowed to wait for a file.
// getDatedThoughts(page) -> [{ text, date }] from a parsed page (readPage); a thought already sent on is left out
// makeDatedThoughtsKeeper(plugin) -> { refresh, getPagePath }: refresh() reads the page again and never throws. The
// same read keeps the open Todo thoughts on plugin.openTodos (open-todos.ts) for the Personal Home's Todos card.
// Test: dev/loom/shuttle/test/home/dated-thoughts.test.js
const { readPage, getThoughts } = require('../../../bolts/src/scratch-page/scratch-page.js');
const { findDayInText } = require('../../../bolts/src/scratch-page/find-day-in-text.js');
const { getOpenTodos, getLooseTodos } = require('./open-todos.ts');
const { getVaultPath } = require('./vault-path.ts');
const { getCleanScratchLabels, getLabelTags } = require('../look/scratch-labels-settings.ts');

const { getScratchPageOf } = require('../look/folders-settings.ts');

type DatedThought = { text: string; date: string };
type OpenTodo = ReturnType<typeof getOpenTodos>[number];

/** @returns whether the thought has gone elsewhere (the engine's inbox, a project note) and lives on there */
function hasGoneElsewhere(thought: any): boolean {
  return Boolean(thought.stamp && (thought.stamp.sentOn || thought.stamp.filedTo));
}

/** @returns the thoughts of the page that name a day, in page order (newest day first, as the page is) */
function getDatedThoughts(page: any): DatedThought[] {
  const found: DatedThought[] = [];
  for (const day of (page && page.days) || []) {
    for (const thought of getThoughts(day)) {
      if (hasGoneElsewhere(thought)) continue;
      const written = (thought.stamp && thought.stamp.written) || day.date;
      const named = written ? findDayInText(thought.text, written) : null;
      if (named) found.push({ text: thought.text, date: named.date });
    }
  }
  return found;
}

/** @param plugin the plugin: settings (scratchPagePath) and the vault adapter; datedThoughts is set on it
 * @returns refresh() = read the page again (a missing or unreadable page gives none); getPagePath() = its path */
function makeDatedThoughtsKeeper(plugin: any) {
  const getPagePath = (): string => getVaultPath(getScratchPageOf(plugin.settings));
  Object.assign(plugin, { datedThoughts: [], openTodos: [], looseTodos: [] });
  async function refresh(): Promise<void> {
    let found: DatedThought[] = [];
    let todos: OpenTodo[] = [];
    let loose: OpenTodo[] = [];
    try {
      const adapter = plugin.app.vault.adapter;
      const path = getPagePath();
      if (await adapter.exists(path)) {
        const page = readPage(
          await adapter.read(path),
          getLabelTags(getCleanScratchLabels(plugin.settings?.scratchLabels))
        );
        found = getDatedThoughts(page);
        todos = getOpenTodos(page);
        loose = getLooseTodos(page);
      }
    } catch {
      found = []; // (an unreadable page shows nothing on Home; the page itself is untouched)
      todos = [];
      loose = [];
    }
    Object.assign(plugin, { datedThoughts: found, openTodos: todos, looseTodos: loose });
  }
  return { refresh, getPagePath };
}

if (typeof module !== 'undefined') module.exports = { getDatedThoughts, makeDatedThoughtsKeeper };
