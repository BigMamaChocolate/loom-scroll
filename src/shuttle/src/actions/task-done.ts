// caps: none
// Shuttle (view-model): action `task-done`, Done on a "Next task" card: one Loom command (the tasks job's apply ticks
// the line, or gives the task note `status: done`), so it is one undo step under the title Task. The notice says how
// to take it back; a refused Done says why and the card stays. The outcome has no `gone`: that would keep the card id
// in the view's put-away set, and "Undo last task" could not bring the card back. The card goes by itself, as the
// changed note's findings are stale, and `next` has Home show the next task at once. Registry: actions.ts. Tested in
// Node: shuttle/test/actions/task-done.test.js.
const TASK_UNDO_LABEL = 'Task';
const TASK_DONE_SAID = 'Done. Run "Undo last task" to take it back.';
const TASK_REFUSED = 'That could not be ticked.';

const taskDone = {
  id: 'task-done',
  closes: { kind: 'done', lead: 'tick' },
  run: async (card: any, _act: any, host: any): Promise<Record<string, any>> => {
    if (!host?.command) return { error: 'Home is not ready yet.' };
    const result = await host.command(card.id, 'task-done', { title: TASK_UNDO_LABEL });
    return result?.done ? { said: TASK_DONE_SAID, next: true } : { error: result?.error || TASK_REFUSED };
  }
};

if (typeof module !== 'undefined') module.exports = { taskDone, TASK_UNDO_LABEL };
