// caps: none
// Bolts (tutorials): what a tutorial note holds and where it lives. The same shape as a note "Add a project" makes:
// properties type project and status active, then a "## Todos" heading with one open checkbox per to-do; the note's
// name is its title (no H1). An intro line, when the tutorial has one, sits between the properties and Todos.
//   getTutorialNoteText(tutorial) -> the whole note
//   getTutorialPath(tutorial, folder?) -> "Start here/<title>.md" (the Start here folder as named now, when given)
// Tested in Node: test/tutorials/tutorial-note-text.test.js.
const { TUTORIAL_FOLDER } = require('./tutorial-list.ts');

const PROPERTIES = ['---', 'type: project', 'status: active', '---'];

type NoteParts = { title: string; intro: string; todos: { text: string }[] };

function getTutorialNoteText(tutorial: NoteParts): string {
  const intro = tutorial.intro ? [tutorial.intro, ''] : [];
  const todos = tutorial.todos.map((todo) => `- [ ] ${todo.text}`);
  return [...PROPERTIES, ...intro, '## Todos', ...todos, ''].join('\n');
}

const getTutorialPath = (tutorial: { title: string }, folder: string = TUTORIAL_FOLDER): string =>
  `${folder}/${tutorial.title}.md`;

if (typeof module !== 'undefined') module.exports = { getTutorialNoteText, getTutorialPath };
