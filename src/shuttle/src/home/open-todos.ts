// caps: none
// Shuttle (view-model): the open Todo thoughts of the Scratch page. A Todo is a thought labelled #todo (a checkbox
// line); it is open while its box is unticked. The page lists the newest day first and the newest thought first
// inside a day, so page order is newest first.
//   getOpenTodos(page, limit)        for Home's Todos card: at most three LOOSE Todos (one filed into a project note
//                                    lives there now and shows on the Next task card), each with the place that finds
//                                    the thought again on the page (a tick goes there)
//   getUnfiledTodos(page, projects)  for the Todo filer: every open Todo not filed and not sent the old way, except
//                                    one already tried against this many open projects, each with its day
//   getLooseTodos(page)              every open Todo not filed and not sent on, tried or not (the project idea's pool)
// Pure (tested in Node: test/home/open-todos.test.js).
const { getThoughts } = require('../../../bolts/src/scratch-page/scratch-page.js');
const { TODO_TAG } = require('../../../bolts/src/scratch-page/scratch-label.js');
const { getPlaces } = require('../view-models/scratch-page-days.ts');

type Place = { day: number; thought: number; identity: { written: string | null; words: string } };
type OpenTodo = { text: string; place: Place };
type UnfiledTodo = OpenTodo & { day: string | null };

const MOST_TODOS = 3;

/** @returns the open Todo thoughts of the page, newest first, with their day (the ones the caller's rule wants) */
function listOpenTodos(page: any, isWanted: (thought: any) => boolean): UnfiledTodo[] {
  const days = (page && page.days) || [];
  const places = getPlaces(days);
  const open: UnfiledTodo[] = [];
  for (const day of days) {
    for (const thought of getThoughts(day)) {
      const place = places.get(thought);
      if (place && thought.label === TODO_TAG && thought.done === false && isWanted(thought))
        open.push({ text: thought.text, place, day: day.date });
    }
  }
  return open;
}

/**
 * @param page the page readPage gives (undefined: no page) @param limit the most to give (default three)
 * @returns the open loose Todo thoughts, newest first
 */
function getOpenTodos(page: any, limit: number = MOST_TODOS): OpenTodo[] {
  const open = listOpenTodos(page, (thought) => !(thought.stamp && thought.stamp.filedTo));
  return open.slice(0, limit).map(({ text, place }) => ({ text, place }));
}

/**
 * @param page the page readPage gives @param projectCount how many open projects there are now
 * @returns the open Todos still to try against the projects, newest first
 */
function getUnfiledTodos(page: any, projectCount: number): UnfiledTodo[] {
  return listOpenTodos(page, (thought) => {
    const stamp = thought.stamp || {};
    return !stamp.filedTo && !stamp.sentOn && stamp.triedFor !== projectCount;
  });
}

/**
 * @param page the page readPage gives
 * @returns every open Todo not filed and not sent on (tried or not), newest first, for the project idea
 */
function getLooseTodos(page: any): UnfiledTodo[] {
  return listOpenTodos(page, (thought) => {
    const stamp = thought.stamp || {};
    return !stamp.filedTo && !stamp.sentOn;
  });
}

if (typeof module !== 'undefined') module.exports = { getOpenTodos, getUnfiledTodos, getLooseTodos, MOST_TODOS };
