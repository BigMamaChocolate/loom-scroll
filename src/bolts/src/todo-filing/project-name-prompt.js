// caps: none
// Todo filing, naming the project: the one chat request that asks the local model for a short project name for a group
// of to-dos. Pure (tested in Node: test/todo-filing/project-name-prompt.test.js).

const SYSTEM =
  'You name projects. Given a group of related to-dos, give a short project name, 1 to 3 words, Title case first ' +
  'word only (for example "Sleep gear" or "Shed roof"). No punctuation. Answer with JSON only: {"name": "..."}.';
const SCHEMA = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] };
const MOST_TOKENS = 40;

/** @param {string[]} todoWords the to-dos' words
 * @returns {{ system: string, user: string, schema: object, temperature: number, maxTokens: number }} */
function buildProjectNameRequest(todoWords) {
  const user =
    'Give a short project name, 1 to 3 words, Title case first word only, for these to-dos:\n' +
    todoWords.map((words) => `- ${words}`).join('\n');
  return { system: SYSTEM, user, schema: SCHEMA, temperature: 0, maxTokens: MOST_TOKENS };
}

if (typeof module !== 'undefined') module.exports = { buildProjectNameRequest };
