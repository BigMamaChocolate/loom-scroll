// caps: notes-read, notes-write
// Shuttle (mapping): the Todo filer, PC only. An open Scratch Todo that is not filed is embedded with the local model
// and compared with the open projects (each embedded as name + aliases + the start of its body; those vectors are
// cached by path and file time). The best match over the floor (MATCH_FLOOR) gets ONE yes/no question to the chat
// model; only a yes files the Todo: the project note first (todo-note-editor.ts), then the thought's stamp (filedTo,
// filedOn), then the Notice "Filed under <project>: <words>". A Todo that fails the floor or the question is
// remembered in its stamp as the number of open projects it was tried against, so the model is not asked again until
// that number changes. Ollama off or wrong: nothing happens, nothing is shown, nothing is remembered, and the next
// run tries again. A Todo whose question times out twice is skipped for this run (not marked tried) and the rest go on.
// Runs never overlap: a run asked for while one is going runs once more when it ends.
//   run()                    look at the page once (the caller says when: a Todo landed, the plugin started)
//   takeBack(path, lines)    the project note gives the filed lines back: { ok: true, triedFor } or { ok: false }
// Tested in Node on a fake model and vault (test/home/todo-filer.test.js).
const { pickBestProject, MATCH_FLOOR } = require('../../../bolts/src/todo-filing/cosine-pick.js');
const { buildBelongsRequest } = require('../../../bolts/src/todo-filing/belongs-prompt.js');
const { parseBelongsVerdict } = require('../../../bolts/src/todo-filing/belongs-verdict.js');
const { getProjectCardText, getProjectHead } = require('../../../bolts/src/todo-filing/project-card-text.js');
const { getOllamaWithTimeout } = require('../../../bolts/src/ollama/ollama.ts');
const { getUnfiledTodos } = require('./open-todos.ts');

type Project = { path: string; name: string; aliases: string[]; body: string; mtime: number };
type Place = { day: number; thought: number; identity?: { written: string | null; words: string } };
type Ollama = { embed: (texts: string[]) => Promise<ArrayLike<number>[]>; chatJson: (ask: any) => Promise<any> };
type Cache = {
  load: (model: string) => Promise<void>;
  get: (key: string) => Float32Array | undefined;
  set: (key: string, vector: Float32Array) => void;
  save: (keep?: Set<string>) => Promise<void>;
};
type Outcome = { ok: true } | { ok: false };
type PageFiles = {
  readScratchPage: () => Promise<{ ok: true; page: any } | { ok: false; error: string }>;
  moveTodoIntoProject: (
    place: Place,
    project: { path: string },
    writeNote: (lines: string[]) => Promise<boolean>
  ) => Promise<Outcome>;
  markTodoTried: (place: Place, projectCount: number) => Promise<Outcome>;
};
type NoteEditor = {
  add: (path: string, lines: string[]) => Promise<boolean>;
  remove: (path: string, lines: string[]) => Promise<boolean>;
};
type TodoFilerDeps = {
  files: PageFiles;
  getProjects: () => Promise<Project[]>;
  getOllama: () => Ollama | null;
  cache: Cache | null;
  getEmbedModel: () => string;
  noteEditor: NoteEditor;
  notify: (message: string) => void;
  afterChange: () => void;
  afterRun?: () => Promise<void>; // (the end of every run, after filing: the project idea looks at what is still loose)
  timeoutMs?: number; // how long the model may take to answer (default one minute)
};
type Todo = { text: string; place: Place };
type Best = { path: string; name: string };

const DEFAULT_TIMEOUT_MS = 60000;
const MAX_TIMEOUTS_PER_TODO = 2;
const SLOW = 'The local model was too slow to file a todo.';

/** @returns the key a project's vector is kept under: its path and file time (a changed note is embedded again) */
const getCacheKey = (project: Project): string => `todo-project|${project.path}|${project.mtime}`;

/** Keeps the cache to the projects there are now; a cache that cannot be saved is only slower next time. */
async function saveCache(cache: Cache, projects: Project[]): Promise<void> {
  try {
    await cache.save(new Set(projects.map(getCacheKey)));
  } catch {
    // (only a cache: the vectors are made again next time)
  }
}

/** @returns the todos' vectors in order, and each project's vector by path (cached, else asked of the model in the
 * same call as the todos) */
async function getVectors(deps: TodoFilerDeps, ollama: Ollama, input: { todoTexts: string[]; projects: Project[] }) {
  const { cache } = deps;
  const { todoTexts, projects } = input;
  if (cache) await cache.load(deps.getEmbedModel());
  const vectors = new Map<string, ArrayLike<number> | undefined>();
  for (const project of projects) vectors.set(project.path, cache ? cache.get(getCacheKey(project)) : undefined);
  const missing = projects.filter((project) => !vectors.get(project.path));
  const asked = [...todoTexts, ...missing.map((project) => getProjectCardText(project))];
  const answers = await getOllamaWithTimeout(ollama.embed(asked), deps.timeoutMs || DEFAULT_TIMEOUT_MS, SLOW);
  missing.forEach((project, index) => {
    const vector = Float32Array.from(answers[todoTexts.length + index]);
    vectors.set(project.path, vector);
    if (cache) cache.set(getCacheKey(project), vector);
  });
  if (cache && missing.length) await saveCache(cache, projects);
  return { todoVectors: answers.slice(0, todoTexts.length), vectors };
}

/** @returns whether the model says the Todo belongs to the best project (one question) */
async function isBelonging(deps: TodoFilerDeps, ollama: Ollama, pair: { todo: Todo; project: Project }) {
  const { todo, project } = pair;
  const request = buildBelongsRequest(todo.text, { name: project.name, head: getProjectHead(project.body) });
  const answer = await getOllamaWithTimeout(ollama.chatJson(request), deps.timeoutMs || DEFAULT_TIMEOUT_MS, SLOW);
  return parseBelongsVerdict(answer);
}

/** @returns the model's verdict on one Todo, or null when it timed out twice (that Todo is skipped, so one stuck Todo
 * cannot block the rest). The count is per Todo and lives only in this call; a wrong or failed answer still throws. */
async function getVerdictOrSkip(deps: TodoFilerDeps, ollama: Ollama, pair: { todo: Todo; project: Project }) {
  let timeouts = 0;
  while (timeouts < MAX_TIMEOUTS_PER_TODO) {
    try {
      return await isBelonging(deps, ollama, pair);
    } catch (error: any) {
      if (error?.message !== SLOW) throw error;
      timeouts++;
    }
  }
  return null;
}

/** Files one Todo; a failed write leaves it for the next run. */
async function moveTodo(deps: TodoFilerDeps, todo: Todo, best: Best): Promise<void> {
  const writeNote = (lines: string[]) => deps.noteEditor.add(best.path, lines);
  const done = await deps.files.moveTodoIntoProject(todo.place, { path: best.path }, writeNote);
  if (!done.ok) return;
  deps.notify(`Filed under ${best.name}: ${todo.text}`);
  deps.afterChange();
}

/** Tries each Todo against the projects. A Todo that times out twice is skipped; any other model problem throws out
 * of here (the caller stays quiet). */
async function tryTodos(deps: TodoFilerDeps, todos: Todo[], projects: Project[]): Promise<void> {
  const ollama = deps.getOllama();
  if (!ollama) return;
  const todoTexts = todos.map((todo) => todo.text);
  const { todoVectors, vectors } = await getVectors(deps, ollama, { todoTexts, projects });
  const candidates = projects.map((project) => ({
    path: project.path,
    name: project.name,
    vector: vectors.get(project.path) || null
  }));
  for (let index = 0; index < todos.length; index++) {
    const best = pickBestProject(todoVectors[index], candidates, MATCH_FLOOR);
    const project = best && projects.find((each) => each.path === best.path);
    const verdict = project ? await getVerdictOrSkip(deps, ollama, { todo: todos[index], project }) : false;
    if (verdict === null) continue; // twice too slow: left as it is, the next run tries it again
    if (best && verdict) await moveTodo(deps, todos[index], best);
    else await deps.files.markTodoTried(todos[index].place, projects.length);
  }
}

/** Files the page's Todos into the open projects (nothing happens with no projects or an unreadable page). */
async function tryPage(deps: TodoFilerDeps): Promise<void> {
  const read = await deps.files.readScratchPage();
  if (!read.ok) return;
  const projects = await deps.getProjects();
  if (!projects.length) return;
  const todos = getUnfiledTodos(read.page, projects.length);
  if (todos.length) await tryTodos(deps, todos, projects);
}

/** One look at the page; never throws. */
async function runOnce(deps: TodoFilerDeps): Promise<void> {
  try {
    await tryPage(deps);
  } catch {
    // Ollama off, slow or wrong, or the page unreadable: nothing is shown or remembered; the next run tries again
  }
  try {
    if (deps.afterRun) await deps.afterRun();
  } catch {
    // (the hook is quiet itself; a failure here changes nothing)
  }
}

/** @returns how many open projects there are (0 when they cannot be listed) */
async function countProjects(deps: TodoFilerDeps): Promise<number> {
  try {
    return (await deps.getProjects()).length;
  } catch {
    return 0;
  }
}

/** @param deps the page files, the projects, the model, the cache, the note editor and the Notice
 * @returns run() and takeBack() */
function makeTodoFiler(deps: TodoFilerDeps) {
  let current: Promise<void> | null = null;
  let isAnotherWanted = false;
  async function loop(): Promise<void> {
    do {
      isAnotherWanted = false;
      await runOnce(deps);
    } while (isAnotherWanted);
    current = null;
  }
  return {
    run(): Promise<void> {
      if (current) {
        isAnotherWanted = true;
        return current;
      }
      current = loop();
      return current;
    },
    async takeBack(path: string, lines: string[]): Promise<{ ok: true; triedFor: number } | { ok: false }> {
      if (!(await deps.noteEditor.remove(path, lines))) return { ok: false };
      return { ok: true, triedFor: await countProjects(deps) };
    }
  };
}

if (typeof module !== 'undefined') module.exports = { makeTodoFiler };
