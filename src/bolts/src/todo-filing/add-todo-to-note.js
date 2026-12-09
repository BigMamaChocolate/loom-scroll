// caps: none
// Todo filing, writing into a project note: the todo's lines go under the "## Todos" heading, after the last list
// item there (right under the heading when it has none); the heading is made at the end of the note when it is
// missing. Nothing else in the note is touched, and the note's own line ends are kept. The same lines under Todos
// already (a crash between the two writes, then a retry) are not added again, even when ticked since. Pure (tested in
// Node: test/todo-filing/add-todo-to-note.test.js).

const TODOS_HEADING = /^##[ \t]+Todos[ \t]*$/i;
const ANY_HEADING = /^#{1,6}[ \t]/;
const LIST_OR_INDENT = /^(?:[ \t]+\S|[-*+][ \t]|\d+[.)][ \t])/;
const CHECKBOX_START = /^(\s*[-*+][ \t]+)\[[ xX]\]/;

/** @param {string} line @returns {string} the line as an unticked checkbox line, so a ticked copy reads as the same */
const toOpenForm = (line) => line.replace(CHECKBOX_START, '$1[ ]');

/** @param {string[]} lines the note's lines (no line ends) @returns {{ heading: number, end: number }|null} where the
 * Todos section sits: the heading line and the first line after the section */
function findSection(lines) {
  const heading = lines.findIndex((line) => TODOS_HEADING.test(line));
  if (heading < 0) return null;
  let end = heading + 1;
  while (end < lines.length && !ANY_HEADING.test(lines[end])) end++;
  return { heading, end };
}

/** @param {string[]} lines @param {{ heading: number, end: number }} section @param {string[]} todo
 * @returns {boolean} whether the section already holds the two lines one after the other */
function hasTodo(lines, section, todo) {
  for (let index = section.heading + 1; index + todo.length <= section.end; index++) {
    if (todo.every((line, offset) => toOpenForm(lines[index + offset]) === toOpenForm(line))) return true;
  }
  return false;
}

/** @param {string[]} lines @param {{ heading: number, end: number }} section
 * @returns {number} the line after which the new lines go: the last list item of the section, else the heading */
function getInsertAfter(lines, section) {
  for (let index = section.end - 1; index > section.heading; index--) {
    if (LIST_OR_INDENT.test(lines[index])) return index;
  }
  return section.heading;
}

/** @param {string} text the note @param {string[]} todo the todo's lines (no line ends)
 * @returns {{ text: string, isAdded: boolean }} the note with the lines added; unchanged with isAdded false when the
 * same lines are already under Todos */
function addTodoToNote(text, todo) {
  const note = String(text || '');
  const eol = note.includes('\r\n') ? '\r\n' : '\n';
  const lines = note.split(/\r?\n/);
  const section = findSection(lines);
  if (!section) {
    const closed = note === '' || note.endsWith('\n') ? note : note + eol;
    const gap = closed === '' ? '' : eol;
    return { text: `${closed}${gap}## Todos${eol}${todo.map((line) => line + eol).join('')}`, isAdded: true };
  }
  if (hasTodo(lines, section, todo)) return { text: note, isAdded: false };
  const after = getInsertAfter(lines, section);
  // (the text split on line ends: a note ending in a line end has one empty last element, which stays last)
  const added = [...lines.slice(0, after + 1), ...todo, ...lines.slice(after + 1)];
  const isAtEnd = after === lines.length - 1; // (the list item was the last line, with no line end after it)
  return { text: added.join(eol) + (isAtEnd ? eol : ''), isAdded: true };
}

if (typeof module !== 'undefined') module.exports = { addTodoToNote };
