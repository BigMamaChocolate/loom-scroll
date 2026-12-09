// caps: none
// Bolts (tutorials): what a note changing means for the tutorials. Compares the note as it was with the note now (the
// facts of note-facts.ts; `before` is null for a note that is new) and names each thing the person just did:
// a tag that was not there before, a project that is new, a to-do box added to a project, one ticked in a project, a
// liked-video note that is new. Only a change counts: a tag, project or box that was already there ticks nothing.
//   getNoteSignals(before, after, cardTags) -> signal names (tutorial-list.ts SIGNALS)
// cardTags = { decision, conflict }: the tags Home's Best guess and Contradictions cards read (the person may have
// changed them in settings); #done and #loom/never are fixed.
// Pure. Tested in Node: test/tutorials/note-signals.test.js.
const { SIGNALS } = require('./tutorial-list.ts');

type Facts = {
  isQuoteNote?: boolean;
  isProject: boolean;
  tags: string[];
  openTodos: number;
  doneTodos: number;
  hasVideoId: boolean;
};
type CardTags = { decision: string; conflict: string };

function getTagSignals(before: Facts | null, after: Facts, cardTags: CardTags): string[] {
  const wanted: [string, string][] = [
    [cardTags.decision, SIGNALS.tagDecision],
    [cardTags.conflict, SIGNALS.tagConflict],
    ['done', SIGNALS.tagDone],
    ['loom/never', SIGNALS.tagNever]
  ];
  const had = before ? before.tags : [];
  return wanted.filter(([tag]) => after.tags.includes(tag) && !had.includes(tag)).map(([, signal]) => signal);
}

function getProjectSignals(before: Facts | null, after: Facts): string[] {
  if (!after.isProject) return [];
  const was = before && before.isProject ? before : null;
  const signals: string[] = [];
  if (!was) signals.push(SIGNALS.projectAdded);
  if (after.openTodos + after.doneTodos > (was ? was.openTodos + was.doneTodos : 0))
    signals.push(SIGNALS.projectTodoAdded);
  if (after.doneTodos > (was ? was.doneTodos : 0)) signals.push(SIGNALS.projectTodoTicked);
  return signals;
}

function getNoteSignals(before: Facts | null, after: Facts, cardTags: CardTags): string[] {
  const signals = [...getTagSignals(before, after, cardTags), ...getProjectSignals(before, after)];
  if (after.isQuoteNote && !(before && before.isQuoteNote)) signals.push(SIGNALS.tagQuote);
  if (after.hasVideoId && !(before && before.hasVideoId)) signals.push(SIGNALS.youtubeLikesIn);
  return signals;
}

if (typeof module !== 'undefined') module.exports = { getNoteSignals };
