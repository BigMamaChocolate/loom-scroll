// caps: notes-write
'use strict';
// Loom Personal's door to the tutorial notes: the only file that makes, ticks, closes or removes one.
//   makeTutorialNotes({ vault, fileManager, now }) -> the door:
//   createMissingNotes(notes)  makes each missing note ({ path, text, index }; the folder first), never overwrites one;
//                              a note's modified time is one second older per place, so the first tutorial is newest
//   tick(signal)               ticks every to-do the signal names, in every tutorial note there is (one write each)
//   updateAfterChange(file, text, status)  the note changed: its "Done? Remove this tutorial" box ticked sends it to
//                              the trash by Obsidian's own setting (never a hard delete); every other to-do ticked
//                              closes it (status: closed in its properties, which takes it off Home's Projects row)
//   getPathOf(tutorialId) / hasNote(tutorialId)  where a tutorial lives, and whether its note is there
// A note changes only through vault.process (the text is read and written in one step); the properties only through
// fileManager.processFrontMatter. Tested in Node on a fake vault: test/tutorial-notes-door.test.js.
const { TUTORIALS, TUTORIAL_FOLDER } = require('../../../bolts/src/tutorials/tutorial-list.ts');
const { getTutorialPath } = require('../../../bolts/src/tutorials/tutorial-note-text.ts');
const {
  getTickedText,
  getIsFinished,
  getIsRemoveTicked,
  getTodoTextsOfSignal
} = require('../../../bolts/src/tutorials/tutorial-ticks.ts');

const MS_PER_PLACE = 1000;
const CLOSED = 'closed';

/** @param {string} path @returns {any} the tutorial whose note this is, or undefined */
const getTutorialAt = (path, folder = TUTORIAL_FOLDER) =>
  TUTORIALS.find((tutorial) => getTutorialPath(tutorial, folder) === path);

/** @param {string} tutorialId @returns {string} where that tutorial's note lives ('' for an id that is none) */
function getPathOf(tutorialId, folder = TUTORIAL_FOLDER) {
  const tutorial = TUTORIALS.find((entry) => entry.id === tutorialId);
  return tutorial ? getTutorialPath(tutorial, folder) : '';
}

/** @param {any} parts { vault, fileManager, now, getFolder? } (getFolder = the Start here folder as named now)
 * @returns {any} the door */
function makeTutorialNotes(parts) {
  const { vault, fileManager, now } = parts;
  const getFolder = parts.getFolder || (() => TUTORIAL_FOLDER);
  const getFileOf = (tutorialId) => vault.getAbstractFileByPath(getPathOf(tutorialId, getFolder()));

  return {
    getPathOf: (tutorialId) => getPathOf(tutorialId, getFolder()),
    hasNote: (tutorialId) => !!getFileOf(tutorialId),

    /** @returns {Promise<string[]>} the paths made */
    async createMissingNotes(notes) {
      const made = [];
      for (const note of notes) {
        if (vault.getAbstractFileByPath(note.path)) continue;
        const folder = note.path.slice(0, note.path.lastIndexOf('/'));
        if (!vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);
        await vault.create(note.path, note.text, { mtime: now() - note.index * MS_PER_PLACE });
        made.push(note.path);
      }
      return made;
    },

    async tick(signal) {
      for (const { tutorialId, todoText } of getTodoTextsOfSignal(signal)) {
        const file = getFileOf(tutorialId);
        if (file) await vault.process(file, (text) => getTickedText(text, todoText));
      }
    },

    /** @param {any} file @param {string} text its text now @param {string} status its status property now */
    async updateAfterChange(file, text, status) {
      const tutorial = getTutorialAt(file.path, getFolder());
      if (!tutorial) return;
      if (getIsRemoveTicked(text)) {
        await fileManager.trashFile(file);
        return;
      }
      if (!getIsFinished(text, tutorial) || String(status || '').toLowerCase() === CLOSED) return;
      await fileManager.processFrontMatter(file, (front) => {
        Object.assign(front, { status: CLOSED });
      });
    }
  };
}

module.exports = { makeTutorialNotes, getTutorialAt, getPathOf };
