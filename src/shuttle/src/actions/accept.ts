// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `accept`, Accept on a "Sort this note?" card: one Loom command (the job's apply writes
// the front matter, one undo step); the card goes and the user is told how to undo. On any other card: not built yet.
// Registry: actions.ts. Tested in Node: shuttle/test/actions/actions.test.js.
const SORT_NOTHING = 'There was nothing to change in that note.';
const SORT_UNDO_HINT = 'Sorted. Run "Undo last sort" to put the note back.';

async function run(card: any, act: any, host: any): Promise<Record<string, any>> {
  if (card.type !== 'sort') return { soon: act.label || act.id };
  if (!host?.command) return { error: 'Home is not ready yet.' };
  const result = await host.command(card.id, 'accept', { title: 'Sort this note?' });
  const changedNothing = result && result.paths && !result.paths.length;
  if (result && result.done) return { gone: true, said: changedNothing ? SORT_NOTHING : SORT_UNDO_HINT };
  return { error: (result && result.error) || 'That note could not be sorted.' };
}

const accept = { id: 'accept', run };

if (typeof module !== 'undefined') module.exports = { SORT_UNDO_HINT, accept };
