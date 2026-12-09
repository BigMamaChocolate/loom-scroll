// caps: none
// Shuttle (mapping): the state that Loom Personal and Loom-Pages share about the Scratch page. Each plugin's main.js is
// its own module, so a module-level variable is no longer one variable for both; this is the one registry object both
// bundles reach through globalThis, made by whichever loads first. It holds
//   queueTails        the write queue of each page path (scratch-page-queue.ts), so both plugins' writes to
//                     Scratch.md stay one after the other;
//   todoFilingHub     the Todo filer's meeting point (todo-filing-hub.ts), installed by Loom Personal;
//   gatherScratchFacts the facts for a saved thought's stamp (installed by Loom-Pages, read by Loom Personal's Home
//                     box door).
// Whoever installs a piece removes it on unload (clearIfOwned), and only when it is still theirs, so a plugin that
// reloads never wipes what the new copy put in. Tested in Node (test/home/shared-page-state.test.js).

type Hub = { onTodoLanded: () => void; filing: { takeBack: (path: string, lines: string[]) => Promise<any> } | null };
type FactsGatherer = (text: string) => Record<string, unknown>;
type PageState = {
  queueTails: Map<string, Promise<unknown>>;
  todoFilingHub: Hub | null;
  gatherScratchFacts: FactsGatherer | null;
};

const REGISTRY_KEY = 'loomScratchPageShared';

/** @returns the one registry both plugins share, made now when this is the first to ask */
function getSharedPageState(): PageState {
  const holder = globalThis as unknown as Record<string, PageState | undefined>;
  const found = holder[REGISTRY_KEY];
  if (found) return found;
  const made: PageState = { queueTails: new Map(), todoFilingHub: null, gatherScratchFacts: null };
  holder[REGISTRY_KEY] = made;
  return made;
}

/** Removes a piece from the registry when `owned` is still the one installed (it never touches a newer copy's piece).
 * @returns true when it was removed */
function clearIfOwned(key: 'todoFilingHub' | 'gatherScratchFacts', owned: unknown): boolean {
  const state = getSharedPageState();
  if (state[key] !== owned) return false;
  state[key] = null;
  return true;
}

if (typeof module !== 'undefined') module.exports = { getSharedPageState, clearIfOwned, REGISTRY_KEY };
