// caps: none
// Bolts (tutorials): ticking a tutorial note's to-dos, as text in and text out.
//   getTickedText(text, todoText)  -> the note with that to-do's open box ticked; the same text when the to-do is not
//                                     there or is already ticked
//   getIsTodoTicked(text, todoText) -> whether that to-do's line is ticked
//   getIsFinished(text, tutorial)  -> every to-do but "Done? Remove this tutorial" is ticked (the tutorial closes)
//   getIsRemoveTicked(text)        -> the "Done? Remove this tutorial" box is ticked (the note is removed)
//   getTodoTextsOfSignal(signal)   -> [{ tutorialId, todoText }]: every to-do of every tutorial that signal ticks
// Pure. Tested in Node: test/tutorials/tutorial-ticks.test.js.
const { TUTORIALS, REMOVE_TEXT } = require('./tutorial-list.ts');

type Todo = { text: string; signal: string };

const escapeText = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const getLinePattern = (todoText: string, box: string): RegExp =>
  new RegExp(`^(\\s*[-*+]\\s+)\\[${box}\\](\\s+${escapeText(todoText)}\\s*)$`);

function getTickedText(text: string, todoText: string): string {
  const open = getLinePattern(todoText, ' ');
  return text
    .split('\n')
    .map((line) => line.replace(open, '$1[x]$2'))
    .join('\n');
}

function getIsTodoTicked(text: string, todoText: string): boolean {
  const ticked = getLinePattern(todoText, '[xX]');
  return text.split('\n').some((line) => ticked.test(line.replace(/\r$/, '')));
}

function getIsFinished(text: string, tutorial: { todos: Todo[] }): boolean {
  return tutorial.todos.filter((todo) => todo.text !== REMOVE_TEXT).every((todo) => getIsTodoTicked(text, todo.text));
}

const getIsRemoveTicked = (text: string): boolean => getIsTodoTicked(text, REMOVE_TEXT);

function getTodoTextsOfSignal(signal: string): { tutorialId: string; todoText: string }[] {
  const found: { tutorialId: string; todoText: string }[] = [];
  for (const tutorial of TUTORIALS)
    for (const todo of tutorial.todos)
      if (todo.signal && todo.signal === signal) found.push({ tutorialId: tutorial.id, todoText: todo.text });
  return found;
}

if (typeof module !== 'undefined')
  module.exports = { getTickedText, getIsTodoTicked, getIsFinished, getIsRemoveTicked, getTodoTextsOfSignal };
