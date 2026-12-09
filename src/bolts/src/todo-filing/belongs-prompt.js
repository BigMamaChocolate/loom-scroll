// caps: none
// Todo filing, the yes/no question: the request the local model gets for one todo and the one project that matched it
// best. Pure (tested in Node: test/todo-filing/belongs-prompt.test.js).

/** @typedef {{ name: string, head: string }} ProjectView (head: the first lines of the project note) */

const SYSTEM =
  'You file to-do items. Given one to-do and one project, decide whether the to-do belongs to that project: it is a ' +
  "task that is part of the project's work. A to-do that only shares a word, or is a general errand, does not. " +
  'Answer with JSON only: {"belongs": true} or {"belongs": false}.';
const SCHEMA = { type: 'object', properties: { belongs: { type: 'boolean' } }, required: ['belongs'] };
const MOST_TOKENS = 40;

/** @param {string} todoText the todo's words @param {ProjectView} project
 * @returns {{ system: string, user: string, schema: object, temperature: number, maxTokens: number }} */
function buildBelongsRequest(todoText, project) {
  const head = String(project.head || '').trim();
  const user =
    `To-do: ${todoText}\n\nProject: ${project.name}` +
    (head ? `\nThe start of the project note:\n${head}` : '') +
    '\n\nDoes this to-do belong to this project?';
  return { system: SYSTEM, user, schema: SCHEMA, temperature: 0, maxTokens: MOST_TOKENS };
}

if (typeof module !== 'undefined') module.exports = { buildBelongsRequest };
