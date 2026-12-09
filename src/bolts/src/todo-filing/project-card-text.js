// caps: none
// Todo filing, what a project is embedded as: its name, its aliases and the first 400 characters of its body (front
// matter left out); and the first few lines of the body that the yes/no question shows. Pure (tested in Node:
// test/todo-filing/project-card-text.test.js).

const { getBodyAfterFrontMatter } = require('../note-text/note-text.ts');

const BODY_CHARS = 400;
const HEAD_LINES = 6;

/** @param {string} body @returns {string[]} the lines after the front matter, blank ones left out, trimmed */
function getBodyLines(body) {
  return getBodyAfterFrontMatter(String(body || ''), 'clip')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** @param {{ name: string, aliases?: string[]|string, body?: string }} project
 * @returns {string} the name, the aliases, then the start of the body, each on its own line */
function getProjectCardText(project) {
  const aliases = [].concat(project.aliases || []).filter(Boolean);
  const body = getBodyLines(project.body).join('\n').slice(0, BODY_CHARS);
  return [project.name, aliases.join(', '), body].filter(Boolean).join('\n');
}

/** @param {string} body @returns {string} the first few lines of the body, cut to 400 characters */
function getProjectHead(body) {
  return getBodyLines(body).slice(0, HEAD_LINES).join('\n').slice(0, BODY_CHARS);
}

if (typeof module !== 'undefined') module.exports = { getProjectCardText, getProjectHead, BODY_CHARS };
