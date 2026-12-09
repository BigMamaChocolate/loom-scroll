// caps: none
// Bolts (tutorials): which tutorial notes to make, and when. Only on a true first run (the load that started it, the
// same signal the start card uses), and a note that is already there is never made again or overwritten.
//   getTutorialNotesToMake(isFirstRun, existingPaths, folder?) -> [{ path, text, index }] in the order to create them:
//   last
//   tutorial first, so the first tutorial is the newest note and heads Home's Projects row (it shows the newest
//   projects first). `index` is the tutorial's place (0 = first): the plugin gives a note a modified time one second
//   older per place, so the order holds even when notes are made in the same millisecond.
// Pure. Tested in Node: test/tutorials/tutorial-plan.test.js.
const { TUTORIALS, TUTORIAL_FOLDER } = require('./tutorial-list.ts');
const { getTutorialNoteText, getTutorialPath } = require('./tutorial-note-text.ts');

type NoteToMake = { path: string; text: string; index: number };

function getTutorialNotesToMake(
  isFirstRun: boolean,
  existingPaths: string[],
  folder: string = TUTORIAL_FOLDER
): NoteToMake[] {
  if (!isFirstRun) return [];
  const notes: NoteToMake[] = TUTORIALS.map((tutorial: any, index: number) => ({
    path: getTutorialPath(tutorial, folder),
    text: getTutorialNoteText(tutorial),
    index
  }));
  return notes.filter((note: NoteToMake) => !existingPaths.includes(note.path)).reverse();
}

if (typeof module !== 'undefined') module.exports = { getTutorialNotesToMake };
