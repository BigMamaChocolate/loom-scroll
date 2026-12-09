// caps: none
// Shuttle (mapping): the project idea's setting, kept in the plugin settings (data.json, which syncs): the ONE current
// proposal { key, name, todos: [{ words, written }] } and the proposals seen so far ({ key, words: [...] }, the newest
// 20), so a Never on a card can be remembered by the todos it held. The key comes from the name, so a Later or Never on
// the card (Loom's decisions) holds while the group changes a little.
//   getCleanProjectIdea(raw)               a well-formed setting from anything saved
//   getProjectIdeaKey(name)                the decision key of the card
//   getWithIdea(setting, idea)             the idea as the current one, and remembered as seen
//   getWithoutIdea(setting)                no current idea (the seen ones stay)
//   getNeverGroups(setting, decisions)     the todo words of every seen proposal the user said Never to
// Pure (tested in Node: test/home/project-idea-setting.test.js).

type IdeaTodo = { words: string; written: string | null };
type Idea = { key: string; name: string; todos: IdeaTodo[] };
type Seen = { key: string; words: string[] };
type ProjectIdeaSetting = { current: Idea | null; seen: Seen[] };

const KEY_PREFIX = 'project-idea:';
const MOST_SEEN = 20;

const isRecord = (value: unknown): value is Record<string, any> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** @returns the todo when it reads as one ({ words, written }), else null */
function getCleanTodo(raw: unknown): IdeaTodo | null {
  if (!isRecord(raw) || typeof raw.words !== 'string' || !raw.words) return null;
  return { words: raw.words, written: typeof raw.written === 'string' ? raw.written : null };
}

/** @returns the idea when it reads as one, else null */
function getCleanIdea(raw: unknown): Idea | null {
  if (!isRecord(raw) || typeof raw.key !== 'string' || typeof raw.name !== 'string' || !raw.key || !raw.name)
    return null;
  const todos = (Array.isArray(raw.todos) ? raw.todos : [])
    .map(getCleanTodo)
    .filter((todo): todo is IdeaTodo => todo !== null);
  return todos.length ? { key: raw.key, name: raw.name, todos } : null;
}

/** @returns the seen entry when it reads as one, else null */
function getCleanSeen(raw: unknown): Seen | null {
  if (!isRecord(raw) || typeof raw.key !== 'string' || !Array.isArray(raw.words)) return null;
  return { key: raw.key, words: raw.words.filter((words): words is string => typeof words === 'string') };
}

/** @param raw whatever was saved @returns a well-formed setting */
function getCleanProjectIdea(raw: unknown): ProjectIdeaSetting {
  const source = isRecord(raw) ? raw : {};
  const seen = (Array.isArray(source.seen) ? source.seen : [])
    .map(getCleanSeen)
    .filter((entry): entry is Seen => entry !== null);
  return { current: getCleanIdea(source.current), seen: seen.slice(-MOST_SEEN) };
}

/** @returns the decision key of the card for a project name (case aside) */
const getProjectIdeaKey = (name: string): string => KEY_PREFIX + String(name).trim().toLowerCase();

/** @returns the setting with the idea current, and remembered as seen (an older entry of the same key is replaced) */
function getWithIdea(setting: ProjectIdeaSetting, idea: Idea): ProjectIdeaSetting {
  const seen = setting.seen.filter((entry) => entry.key !== idea.key);
  seen.push({ key: idea.key, words: idea.todos.map((todo) => todo.words) });
  return { current: idea, seen: seen.slice(-MOST_SEEN) };
}

/** @returns the setting with no current idea */
const getWithoutIdea = (setting: ProjectIdeaSetting): ProjectIdeaSetting => ({ current: null, seen: setting.seen });

/** @param decisions Loom's decisions by card key @returns the todo words of each seen proposal that was turned down */
function getNeverGroups(setting: ProjectIdeaSetting, decisions: Record<string, any> | undefined): string[][] {
  return setting.seen
    .filter((entry) => decisions && decisions[entry.key] && decisions[entry.key].status === 'never')
    .map((entry) => entry.words);
}

if (typeof module !== 'undefined')
  module.exports = { getCleanProjectIdea, getProjectIdeaKey, getWithIdea, getWithoutIdea, getNeverGroups };
