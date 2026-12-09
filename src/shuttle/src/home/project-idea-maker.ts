// caps: notes-read, notes-write
// Shuttle (mapping): Yes on the "Make a project" card. The todos of the current proposal that are STILL loose open
// Scratch todos (a ticked, relabelled or already filed one is skipped) go into a project note, then are marked:
//   1. fewer than two still loose: nothing is made, the proposal is dropped quietly;
//   2. an open project of that name is filed into; else Projects/<name>.md is made FIRST (front matter type project and
//      status active, a Todos heading, each todo's two lines; todo-note-lines.ts form) through createNote;
//   3. each thought's stamp is marked filedTo and filedOn through the page queue (moveTodoIntoProject: the note write
//      there only checks the lines are under Todos, which they are);
//   4. the proposal goes and Home is told.
// A crash between 2 and 3 is retried by the next Yes: the note is there, so its lines are added only when missing (no
// doubles) and the thoughts get marked. A note that cannot be made marks nothing and keeps the proposal.
//   make()   -> { ok: true, said? } (said: the Notice words; absent when the proposal was dropped) | { ok: false,
//   error }
// Tested in Node on a fake vault (test/home/project-idea-maker.test.js).
const { getNewProjectNote } = require('../../../bolts/src/todo-filing/project-note-text.js');
const { getStillLooseTodos } = require('../../../bolts/src/todo-filing/still-loose-todos.js');
const { getTodoLines } = require('../../../bolts/src/todo-filing/todo-note-lines.js');
const { getLooseTodos } = require('./open-todos.ts');
const { getWithoutIdea } = require('./project-idea-setting.ts');
const { FOLDER_DEFAULTS } = require('../../../bolts/src/folder-names/folder-names.ts');

type Place = { day: number; thought: number; identity?: { written: string | null; words: string } };
type Setting = {
  current: { key: string; name: string; todos: { words: string; written: string | null }[] } | null;
  seen: any[];
};
type Loose = { text: string; day: string | null; place: Place };
type Result = { ok: true; said?: string } | { ok: false; error: string };
type MakerDeps = {
  files: {
    readScratchPage: () => Promise<{ ok: true; page: any } | { ok: false; error: string }>;
    moveTodoIntoProject: (
      place: Place,
      project: { path: string },
      writeNote: (lines: string[]) => Promise<boolean>
    ) => Promise<{ ok: true } | { ok: false }>;
  };
  getProjects: () => Promise<{ path: string; name: string }[]>;
  noteEditor: { add: (path: string, lines: string[]) => Promise<boolean> };
  createNote: (path: string, text: string) => Promise<boolean>;
  isNoteThere: (path: string) => boolean;
  getProjectsFolder?: () => string; // the Projects folder by the folder names (today's name without)
  store: { get: () => Setting; save: (setting: Setting) => Promise<unknown> };
  afterChange: () => void;
};

const LEAST_TODOS = 2;
const NOT_MADE = 'That project could not be made.';

/** @returns the two lines of a todo as they go in the note */
const getLinesOf = (todo: Loose): string[] =>
  getTodoLines(todo.text, todo.day || (todo.place.identity && todo.place.identity.written) || '');

/** Drops the proposal and tells Home. */
async function dropIdea(deps: MakerDeps): Promise<void> {
  await deps.store.save(getWithoutIdea(deps.store.get()));
  deps.afterChange();
}

/** @returns the path of the note the todos go into: an open project of that name, else a new Projects note */
async function getTargetPath(deps: MakerDeps, name: string): Promise<string> {
  const same = (await deps.getProjects()).find((project) => project.name.toLowerCase() === name.toLowerCase());
  const folder = deps.getProjectsFolder ? deps.getProjectsFolder() : FOLDER_DEFAULTS.projects;
  return same ? same.path : `${folder}/${name}.md`;
}

/** @returns whether the note is there with the todos' lines: made now, or already there (a retry) and added to */
async function writeNote(deps: MakerDeps, path: string, todos: Loose[]): Promise<boolean> {
  if (!deps.isNoteThere(path)) return deps.createNote(path, getNewProjectNote(todos.map(getLinesOf)));
  for (const todo of todos) if (!(await deps.noteEditor.add(path, getLinesOf(todo)))) return false;
  return true;
}

/** @param deps the page files, the projects, the note makers, the setting's store and the redraw @returns make() */
function makeProjectIdeaMaker(deps: MakerDeps) {
  return {
    async make(): Promise<Result> {
      const idea = deps.store.get().current;
      if (!idea) return { ok: false, error: NOT_MADE };
      const read = await deps.files.readScratchPage();
      if (!read.ok) return { ok: false, error: NOT_MADE };
      const todos = getStillLooseTodos(idea.todos, getLooseTodos(read.page)) as Loose[];
      if (todos.length < LEAST_TODOS) {
        await dropIdea(deps);
        return { ok: true };
      }
      const isExisting = (await deps.getProjects()).some(
        (project) => project.name.toLowerCase() === idea.name.toLowerCase()
      );
      const path = await getTargetPath(deps, idea.name);
      if (!(await writeNote(deps, path, todos))) return { ok: false, error: NOT_MADE };
      const add = (lines: string[]) => deps.noteEditor.add(path, lines);
      for (const todo of todos) await deps.files.moveTodoIntoProject(todo.place, { path }, add);
      await dropIdea(deps);
      return { ok: true, said: isExisting ? `Added to ${idea.name}` : `Made project ${idea.name}` };
    }
  };
}

if (typeof module !== 'undefined') module.exports = { makeProjectIdeaMaker };
