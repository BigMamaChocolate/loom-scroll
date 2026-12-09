// caps: notes-write
// Shuttle (mapping): the Scratch page's side of filing a Todo into a project note, over the page files
// (scratch-page-files.ts hands in its page change).
//   moveTodoIntoProject(place, target)   inside the page queue, on a page read fresh: the thought must still be an
//                                        open loose Todo; the project note is written FIRST (target.writeNote gets
//                                        the two lines and says whether it worked); only then is the thought's stamp
//                                        marked filed (filedTo, filedOn). A note that cannot be written marks
//                                        nothing. A crash between the two writes leaves the note written and the
//                                        thought unmarked: the retry finds the same lines under Todos and only marks
//                                        (todo-note-editor.ts).
//   markTodoTried(place, projectCount)   remembers that the Todo matched none of this many open projects
// The thought stays on the page as a record. Tested in Node (test/home/scratch-filing-files.test.js).
const { setStamp } = require('../../../bolts/src/scratch-page/scratch-page.js');
const { TODO_TAG } = require('../../../bolts/src/scratch-page/scratch-label.js');
const { getTodoLines } = require('../../../bolts/src/todo-filing/todo-note-lines.js');
const { findThought } = require('./scratch-page-text.ts');

type Place = { day: number; thought: number; identity?: { written: string | null; words: string } };
type Failure = { ok: false; error: string };
type Done = { ok: true };
type PageOutcome = { page: any } | Failure;
type FilingDeps = {
  changePage: (edit: (page: any) => Promise<PageOutcome> | PageOutcome) => Promise<Done | Failure>;
  getNow: () => Date;
};
type Target = { path: string; writeNote: (lines: string[]) => Promise<boolean> };

const NOT_ON_PAGE = 'That thought is not on the page';
const NOT_OPEN_TODO = 'That thought is not an open Todo waiting to be filed';
const NOT_WRITTEN = 'The project note could not be written';

/** @returns whether the thought is an open Todo that is not filed or sent on */
function isLooseOpenTodo(thought: any): boolean {
  const stamp = thought.stamp || {};
  return thought.label === TODO_TAG && thought.done === false && !stamp.filedTo && !stamp.sentOn;
}

/** @returns the stamp without the count of tries */
function getWithoutTries(stamp: any): any {
  const rest = { ...stamp };
  delete rest.triedFor;
  return rest;
}

/** @returns whether the project note took the lines (a note that throws did not) */
async function isNoteWritten(target: Target, lines: string[]): Promise<boolean> {
  try {
    return await target.writeNote(lines);
  } catch {
    return false; // (the page stays as it was; the Todo is tried again next time)
  }
}

/** Files the Todo: the project note first, then the stamp. */
function moveTodoIntoProject(deps: FilingDeps, place: Place, target: Target): Promise<Done | Failure> {
  return deps.changePage(async (page) => {
    const found = findThought(page, place);
    if (!found) return { ok: false, error: NOT_ON_PAGE } as Failure;
    if (!isLooseOpenTodo(found.thought)) return { ok: false, error: NOT_OPEN_TODO } as Failure;
    const day = found.day.date || (found.thought.stamp && found.thought.stamp.written) || '';
    if (!(await isNoteWritten(target, getTodoLines(found.thought.text, day)))) {
      return { ok: false, error: NOT_WRITTEN } as Failure;
    }
    const stamp = {
      ...getWithoutTries(found.thought.stamp || {}),
      filedTo: target.path,
      filedOn: deps.getNow().toISOString()
    };
    return { page: setStamp(page, found.place, stamp) };
  });
}

/** Remembers a try that matched nothing (the count of open projects it was tried against). */
function markTodoTried(deps: FilingDeps, place: Place, projectCount: number): Promise<Done | Failure> {
  return deps.changePage((page) => {
    const found = findThought(page, place);
    if (!found) return { ok: false, error: NOT_ON_PAGE } as Failure;
    const stamp = found.thought.stamp || {};
    if (stamp.triedFor === projectCount) return { page };
    return { page: setStamp(page, found.place, { ...stamp, triedFor: projectCount }) };
  });
}

if (typeof module !== 'undefined') module.exports = { moveTodoIntoProject, markTodoTried };
