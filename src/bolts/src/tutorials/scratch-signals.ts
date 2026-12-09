// caps: none
// Bolts (tutorials): what a change to the Scratch page means for the tutorials. Reads the page as it was and as it is
// (scratch-page.js) and names each thing the person just did there: a thought typed on the page (not parked from
// Home's box, not from the phone), a thought given a label, a Todo thought ticked.
//   getScratchSignals(before, after, labelTags) -> signal names (tutorial-list.ts SIGNALS)
// before/after are the page's text; labelTags are the tags that count as labels (the person's label list).
// Pure. Tested in Node: test/tutorials/scratch-signals.test.js.
const { readPage, getThoughts } = require('../scratch-page/scratch-page.js');
const { SIGNALS } = require('./tutorial-list.ts');

const PAGE_SOURCE = 'page';
const TODO_LABEL = 'todo';

type Thought = { label: string | null; done: unknown; stamp: { context?: { source?: string } } | null };

function getCounts(text: string, labelTags: string[]) {
  const thoughts: Thought[] = readPage(text, labelTags).days.flatMap((day: unknown) => getThoughts(day));
  return {
    typed: thoughts.filter((thought) => thought.stamp?.context?.source === PAGE_SOURCE).length,
    labelled: thoughts.filter((thought) => thought.label).length,
    todoTicked: thoughts.filter((thought) => thought.label === TODO_LABEL && thought.done === true).length
  };
}

function getScratchSignals(before: string, after: string, labelTags: string[]): string[] {
  const was = getCounts(before, labelTags);
  const now = getCounts(after, labelTags);
  const signals: string[] = [];
  if (now.typed > was.typed) signals.push(SIGNALS.scratchTyped);
  if (now.labelled > was.labelled) signals.push(SIGNALS.scratchLabelled);
  if (now.todoTicked > was.todoTicked) signals.push(SIGNALS.scratchTodoTicked);
  return signals;
}

if (typeof module !== 'undefined') module.exports = { getScratchSignals };
