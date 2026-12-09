// caps: none
// Loom Personal: the "Undo last note" command: takes back the line a card Note button wrote (home-card-note.ts).
// Run: node dev/loom/plugins/loom-personal/test/card-note-command.test.js
const CARD_NOTE_LABEL = 'Note';

/** Undo last note: takes back the line a card's Note button wrote (one undo step titled Note). */
function registerCardNoteUndo(plugin, Notice) {
  plugin.addCommand({
    id: 'undo-card-note',
    name: 'Undo last note',
    callback: async () => {
      const result = plugin.home ? await plugin.home.undoLast(CARD_NOTE_LABEL) : { done: false };
      new Notice(result.done ? 'Took the note back.' : result.error || 'Nothing to undo.');
    }
  });
}

if (typeof module !== 'undefined') module.exports = { registerCardNoteUndo };
