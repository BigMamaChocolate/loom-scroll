// caps: none
// Shuttle (view-model) mapper `tasks` (channel feed; kind task): the "Next task" card, ONE task at a time, no count.
// The task is the one in the note made first (data.created), a note's own lines in the order they are written, a task
// note before the lines of its own note. When a note was last changed does not count, so ticking a line, or undoing the
// tick, never moves the other tasks. A task put away (Not now is a later that is not over yet, done, never) is skipped
// here, before the one is picked, so the next task shows. Nothing says how many wait, how late or how often.
// Buttons: Done (a command: apply-task-card-action.ts) and Not now (a put-away until tomorrow: actions/not-now.ts),
// nothing else: with more the slot's buttons wrap onto a second row and the task is cut to its first word. The words
// are the Next task slot's own (tag "Next task · one card").
// kit requires (dev/tools/to-modules.js)
const { loomWorkAway } = require('./away-map.ts');

const getByText = (first: string, second: string): number => (first < second ? -1 : first > second ? 1 : 0);

/** The note made first; the same age (or the same note): the path, then the place in the note. */
const getOldestFirst = (first: any, second: any): number =>
  first.data.created - second.data.created ||
  getByText(first.data.path, second.data.path) ||
  first.data.order - second.data.order;

const getKeyOf = (finding: any): string => 'task:' + finding.subject;

function getTaskCard(found: any, now: number) {
  const { path, text } = found.data;
  const cardId = getKeyOf(found);
  const actions = [
    { id: 'task-done', label: 'Done', style: 'solid' },
    { id: 'notnow', label: 'Not now', style: 'line' }
  ];
  return {
    id: cardId,
    key: cardId,
    type: 'handme',
    moment: 'other',
    shape: 'plain',
    size: 'wide',
    source: 'Tasks',
    tag: 'Next task · one card',
    title: text,
    actions,
    paths: [path],
    findings: [found.id],
    stamp: now
  };
}

const loomMapTasks = {
  id: 'tasks',
  caps: [],
  host: 'personal',
  channel: 'feed',
  kinds: ['task'],
  present(findings, ctx) {
    const okFor = loomWorkAway.okFor(ctx.decisions.all(), ctx.now);
    const next = findings.filter((found) => found.kind === 'task' && okFor(getKeyOf(found))).sort(getOldestFirst)[0];
    return next ? [getTaskCard(next, ctx.now)] : [];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapTasks };
