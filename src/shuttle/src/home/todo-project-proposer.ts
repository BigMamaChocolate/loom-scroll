// caps: notes-read
// Shuttle (mapping): the project idea proposer, PC only. After a Todo filer run, the loose open Scratch todos (not
// filed, not sent on) are embedded with the local model; the largest group of three or more alike ones (bolts
// find-todo-group) gets a short name from the chat model (one JSON call, temperature 0, the filer's timeout) and is
// stored as the ONE current proposal in the project idea setting (project-idea-setting.ts). It is not proposed when it
// shares at least half its todos with a group the user said Never to. The same group as the stored proposal is kept
// as it is (no second question). A page with fewer than three loose todos, or no group, clears the proposal. Ollama
// off, slow or wrong, or a name that is no good: nothing changes, nothing is shown; the next run tries again.
//   propose()   one look at the page; never throws
// Tested in Node on a fake model and vault (test/home/todo-project-proposer.test.js).
const { findTodoGroup, MIN_GROUP } = require('../../../bolts/src/todo-filing/find-todo-group.js');
const { isMostlyNeverd } = require('../../../bolts/src/todo-filing/never-overlap.js');
const { buildProjectNameRequest } = require('../../../bolts/src/todo-filing/project-name-prompt.js');
const { parseProjectName } = require('../../../bolts/src/todo-filing/project-name-verdict.js');
const { getOllamaWithTimeout } = require('../../../bolts/src/ollama/ollama.ts');
const { getLooseTodos } = require('./open-todos.ts');
const { getProjectIdeaKey, getWithIdea, getWithoutIdea, getNeverGroups } = require('./project-idea-setting.ts');

type Ollama = { embed: (texts: string[]) => Promise<ArrayLike<number>[]>; chatJson: (ask: any) => Promise<any> };
type IdeaTodo = { words: string; written: string | null };
type Idea = { key: string; name: string; todos: IdeaTodo[] };
type Setting = { current: Idea | null; seen: { key: string; words: string[] }[] };
type Loose = { text: string; place: { identity?: { written: string | null; words: string } } };
type ProposerDeps = {
  files: { readScratchPage: () => Promise<{ ok: true; page: any } | { ok: false; error: string }> };
  getOllama: () => Ollama | null;
  store: { get: () => Setting; save: (setting: Setting) => Promise<unknown> };
  getDecisions: () => Record<string, any>;
  afterChange: () => void;
  timeoutMs?: number;
};

const DEFAULT_TIMEOUT_MS = 60000;
const SLOW = 'The local model was too slow to propose a project.';

/** @returns the todo as the proposal keeps it */
const toIdeaTodo = (todo: Loose): IdeaTodo => ({
  words: todo.text,
  written: (todo.place.identity && todo.place.identity.written) || null
});

/** @returns whether two lists of todos are the same todos (words and written time), whatever the order */
function isSameGroup(first: IdeaTodo[], second: IdeaTodo[]): boolean {
  const getKey = (todo: IdeaTodo) => `${todo.written}|${todo.words}`;
  const known = new Set(first.map(getKey));
  return first.length === second.length && second.every((todo) => known.has(getKey(todo)));
}

/** Stores the setting and tells Home. */
async function save(deps: ProposerDeps, setting: Setting): Promise<void> {
  await deps.store.save(setting);
  deps.afterChange();
}

/** Clears the current proposal when there is one. */
async function clearIdea(deps: ProposerDeps): Promise<void> {
  const setting = deps.store.get();
  if (setting.current) await save(deps, getWithoutIdea(setting));
}

/** @returns the loose todos' group (newest first), or none; asks the model to embed them */
async function getGroup(deps: ProposerDeps, ollama: Ollama, loose: Loose[]): Promise<Loose[]> {
  const asked = ollama.embed(loose.map((todo) => todo.text));
  const vectors = await getOllamaWithTimeout(asked, deps.timeoutMs || DEFAULT_TIMEOUT_MS, SLOW);
  const items = loose.map((_todo, index) => ({ id: String(index), vector: vectors[index] || null }));
  return findTodoGroup(items).map((one: string) => loose[Number(one)]);
}

/** @returns the model's name for the group, or null (a bad name or a model problem is thrown to the caller) */
async function getName(deps: ProposerDeps, ollama: Ollama, group: Loose[]): Promise<string | null> {
  const request = buildProjectNameRequest(group.map((todo) => todo.text));
  const answer = await getOllamaWithTimeout(ollama.chatJson(request), deps.timeoutMs || DEFAULT_TIMEOUT_MS, SLOW);
  return parseProjectName(answer);
}

/** Looks for a group among the loose todos and stores it. A model problem throws out of here. */
async function makeProposalFrom(deps: ProposerDeps, loose: Loose[]): Promise<void> {
  if (loose.length < MIN_GROUP) return clearIdea(deps);
  const ollama = deps.getOllama();
  if (!ollama) return undefined;
  const group = await getGroup(deps, ollama, loose);
  const todos = group.map(toIdeaTodo);
  const setting = deps.store.get();
  const never = getNeverGroups(setting, deps.getDecisions());
  if (
    !todos.length ||
    isMostlyNeverd(
      todos.map((todo) => todo.words),
      never
    )
  )
    return clearIdea(deps);
  if (setting.current && isSameGroup(setting.current.todos, todos)) return undefined;
  const name = await getName(deps, ollama, group);
  if (!name) return clearIdea(deps);
  return save(deps, getWithIdea(setting, { key: getProjectIdeaKey(name), name, todos }));
}

/** @param deps the page files, the model, the setting's store, the decisions and the redraw
 * @returns propose() */
function makeProjectProposer(deps: ProposerDeps) {
  return {
    async propose(): Promise<void> {
      try {
        const read = await deps.files.readScratchPage();
        if (!read.ok) return;
        await makeProposalFrom(deps, getLooseTodos(read.page));
      } catch {
        // Ollama off, slow or wrong, or the page unreadable: nothing is shown or changed; the next run tries again
      }
    }
  };
}

if (typeof module !== 'undefined') module.exports = { makeProjectProposer };
