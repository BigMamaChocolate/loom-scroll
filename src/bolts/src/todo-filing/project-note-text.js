// caps: none
// Todo filing, the text of a new project note: front matter (type project, status active), then the Todos heading with
// each todo's two lines (the same form add-todo-to-note.js writes). No H1: the note's name is its title. Pure
// (tested in
// Node: test/todo-filing/project-note-text.test.js).
const { addTodoToNote } = require('./add-todo-to-note.js');

const FRONT_MATTER = '---\ntype: project\nstatus: active\n---\n';

/** @param {string[][]} todoLines each todo's two lines (todo-note-lines.js) @returns {string} the whole note */
function getNewProjectNote(todoLines) {
  let text = FRONT_MATTER;
  if (!todoLines.length) return addTodoToNote(text, []).text;
  for (const lines of todoLines) text = addTodoToNote(text, lines).text;
  return text;
}

if (typeof module !== 'undefined') module.exports = { getNewProjectNote };
