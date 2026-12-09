// caps: none
// no-test: re-exports the bolt's functions
// Shuttle (view-model): a note's name as a Home card says it. Tapestry may not use Bolts directly, so the Bolts helpers
// come through here. The names Home uses carry the Wh prefix.
const names = require('../../../bolts/src/text/note-names.ts');

if (typeof module !== 'undefined')
  module.exports = {
    getWhTitleWithDate: names.getTitleWithDate,
    getWhIsStampName: names.getIsStampName,
    getWhNoteFirstLine: names.getNoteFirstLine,
    getWhTitleOfNote: names.getTitleOfNote
  };
