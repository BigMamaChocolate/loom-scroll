// caps: notes-write
// Shuttle (mapping): writes a filed Todo's two lines into a project note and takes them back out. Both go through
// the vault's process call, which reads and writes in one step, so an edit made in the note at the same moment is
// not lost. Only the insertion (or the two lines) changes; the rest of the note is byte-identical. The text work is
// in the bolts (add-todo-to-note.js, remove-todo-from-note.js). Never throws: every answer is true or false.
//   add(path, lines)      true when the lines are under "## Todos" now (also when they already were: a retry)
//   remove(path, lines)   true when the lines were there, unticked and unchanged, and are gone now
// Tested in Node (test/home/todo-note-editor.test.js).
const { addTodoToNote } = require('../../../bolts/src/todo-filing/add-todo-to-note.js');
const { removeTodoFromNote } = require('../../../bolts/src/todo-filing/remove-todo-from-note.js');

type Vault = {
  getAbstractFileByPath: (path: string) => any;
  process: (file: any, change: (text: string) => string) => Promise<unknown>;
};

/** @returns the editor over the vault */
function makeTodoNoteEditor(vault: Vault) {
  /** Runs a text change on the note; true when the note exists and the change says it worked. */
  async function changeNote(path: string, edit: (text: string) => { text: string; isDone: boolean }) {
    try {
      const file = vault.getAbstractFileByPath(path);
      if (!file) return false;
      let isDone = false;
      await vault.process(file, (text) => {
        const result = edit(text);
        isDone = result.isDone;
        return result.text;
      });
      return isDone;
    } catch {
      return false;
    }
  }
  return {
    add: (path: string, lines: string[]) =>
      changeNote(path, (text) => ({ text: addTodoToNote(text, lines).text, isDone: true })), // (already there: a yes)
    remove: (path: string, lines: string[]) =>
      changeNote(path, (text) => {
        const removed = removeTodoFromNote(text, lines);
        return { text: removed.text, isDone: removed.isRemoved };
      })
  };
}

if (typeof module !== 'undefined') module.exports = { makeTodoNoteEditor };
