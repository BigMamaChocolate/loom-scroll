// caps: none
// Todo filing, taking a filed todo back out of a project note: the two lines (the unticked checkbox line and its
// "from Scratch" line, exactly as they were filed) are removed. A ticked or edited todo does not match, so nothing is
// removed and the person's change stays. A "## Todos" heading left with nothing under it at the very end of the note
// goes too (one with other items, or with other content after it, stays). Everything else in the note stays
// byte-identical. Pure (tested in Node: test/todo-filing/remove-todo-from-note.test.js).

const TODOS_HEADING = /^##[ \t]+Todos[ \t]*$/i;

/** @param {string[]} lines the note's lines after a take-back
 * @returns {string[]} the same, without a Todos heading that is now the last thing in the note (nothing under it), nor
 * the blank lines before that heading; the last line end of the note is kept */
function getWithoutEmptyHeading(lines) {
  let last = lines.length - 1;
  while (last >= 0 && lines[last].trim() === '') last--;
  if (last < 0 || !TODOS_HEADING.test(lines[last])) return lines;
  let head = last;
  while (head > 0 && lines[head - 1].trim() === '') head--;
  const hasLineEnd = lines.length > 0 && lines[lines.length - 1] === '';
  const kept = lines.slice(0, head);
  return hasLineEnd && kept.length ? [...kept, ''] : kept;
}

/** @param {string} text the note @param {string[]} todo the todo's two lines as filed (no line ends)
 * @returns {{ text: string, isRemoved: boolean }} the note without them, or unchanged with isRemoved false */
function removeTodoFromNote(text, todo) {
  const note = String(text || '');
  const eol = note.includes('\r\n') ? '\r\n' : '\n';
  const lines = note.split(/\r?\n/);
  for (let index = 0; index + todo.length <= lines.length; index++) {
    if (todo.every((line, offset) => lines[index + offset] === line)) {
      const kept = [...lines.slice(0, index), ...lines.slice(index + todo.length)];
      return { text: getWithoutEmptyHeading(kept).join(eol), isRemoved: true };
    }
  }
  return { text: note, isRemoved: false };
}

if (typeof module !== 'undefined') module.exports = { removeTodoFromNote };
