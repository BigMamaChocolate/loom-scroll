// caps: none
// Shuttle (mapping): the one meeting point between the Scratch page files and the PC's Todo filer. The page files
// are made in several places (the Scratch page view, the phone drain, the filer itself), so the filer cannot be
// handed to each; it installs itself here once, on the PC. The page files then
//   notifyTodoLanded()   tell the filer "a Todo landed on the page" (a label change to Todo, a phone Todo folded in),
//   getFilingAccess()    and ask it to take a filed Todo's two lines back out of the project note.
// Nothing installed (a phone, a test): notifying does nothing and there is no access, so a filed Todo cannot be
// released there. A listener that throws never breaks the label change. Tested in Node
// (test/home/todo-filing-hub.test.js). The installed filer lives in the registry both plugins share
// (shared-page-state.ts): Loom Personal installs it, and a labelled Todo typed on a Loom-Pages page still reaches it.
const { getSharedPageState, clearIfOwned } = require('./shared-page-state.ts');

type Taken = { ok: true; triedFor: number } | { ok: false };
type FilingAccess = { takeBack: (path: string, lines: string[]) => Promise<Taken> };
type Hub = { onTodoLanded: () => void; filing: FilingAccess | null };

/** Installs the filer's side (the PC does this once at start). */
function setTodoFilingHub(hub: Hub): void {
  getSharedPageState().todoFilingHub = hub;
}

/** Removes it (tests; the plugin unloading). Given the hub that was installed, it removes only that one, so a plugin
 * that reloaded keeps the new copy's filer. */
function clearTodoFilingHub(hub?: Hub): void {
  if (hub === undefined) getSharedPageState().todoFilingHub = null;
  else clearIfOwned('todoFilingHub', hub);
}

/** Says a Todo landed on the page; quiet when nothing listens or the listener fails. */
function notifyTodoLanded(): void {
  try {
    const installed = getSharedPageState().todoFilingHub;
    if (installed) installed.onTodoLanded();
  } catch {
    // (the label change that told us already worked)
  }
}

/** @returns the way to take a filed Todo's lines back, or null when no filer is installed */
function getFilingAccess(): FilingAccess | null {
  const installed = getSharedPageState().todoFilingHub;
  return installed ? (installed.filing as FilingAccess | null) : null;
}

if (typeof module !== 'undefined')
  module.exports = { setTodoFilingHub, clearTodoFilingHub, notifyTodoLanded, getFilingAccess };
