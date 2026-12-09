// caps: none
// Shuttle (view-model): action `merge`, Merge on a "One note or two?" card (Personal only): one Loom command (the
// duplicates job's apply writes the second note's words at the bottom of the first and sends the second to Obsidian's
// trash), so it is one undo step titled Merge. The card goes at once (`gone`: the pair no longer exists, and its
// finding is only dropped at the next job run). A refused merge says why and the card stays. Registry: actions.ts.
// Tested in Node: shuttle/test/actions/merge.test.js.
const MERGE_UNDO_LABEL = 'Merge';
const MERGE_SAID = "Merged. The second note is in Obsidian's trash.";
const MERGE_REFUSED = 'Those notes could not be merged.';

const merge = {
  id: 'merge',
  run: async (card: any, _act: any, host: any): Promise<Record<string, any>> => {
    if (!host?.command) return { error: 'Home is not ready yet.' };
    const result = await host.command(card.id, 'merge', { title: MERGE_UNDO_LABEL });
    return result?.done ? { gone: true, said: MERGE_SAID } : { error: result?.error || MERGE_REFUSED };
  }
};

if (typeof module !== 'undefined') module.exports = { merge, MERGE_UNDO_LABEL };
