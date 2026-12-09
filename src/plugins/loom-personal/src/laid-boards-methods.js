// caps: none
// Loom Personal keeps the Home boards it has laid out on this device (Obsidian's vault-scoped local storage, like the
// device state in device-methods.js): never in data.json or the plugin folder, which sync. Loaded once at start, before
// Home draws; saved once when Home's warm-up has nothing left to lay (home-tides-warm.ts asks). It is trusted only for
// the board layout that wrote it (stamp: the layout id alone, a hash of every file that look-motif-board.ts,
// laid-boards-store.ts and this file pull in, pasted by the build (kit-build getLayoutId): a change in that code makes
// the old record void, an unrelated rebuild or a deploy (new version) does not;
// a build with no id keeps and loads nothing).
// getLaidBoardsMethods() returns methods that the plugin class takes on (Object.assign onto its prototype), so `this`
// is the plugin.
'use strict';
const {
  hasUnsavedBoards,
  importLaidBoards,
  listLaidBoards,
  markBoardsSaved
} = require('../../../tapestry/src/art/look-motif-board.ts');
const { makeStore, readStore } = require('../../../tapestry/src/art/laid-boards-store.ts');

const LAID_BOARDS_KEY = 'loom-personal-laid-boards'; // this vault's local-storage name for the record
const KEEP_WIDTHS = 3; // the widths Home was last drawn at (window and sidebar changes make new ones)
const TENTHS = 10;
// the build pastes in the layout closure's hash (kit-build withLayoutId); unbuilt: no id
const LAYOUT_ID = '/*__LAYOUT_ID__*/';

/** @param {any} app @returns {boolean} whether this app has local storage to keep a record in */
const hasLocalStorage = (app) =>
  !!app && typeof app.loadLocalStorage === 'function' && typeof app.saveLocalStorage === 'function';

/** @param {string} layoutId @returns {string} the stamp: the layout id, '' when the build has none */
const getStamp = (layoutId) => (/^[0-9a-f]{12}$/.test(layoutId) ? layoutId : '');

/** @returns {object} loadLaidBoards and keepLaidBoards, for Object.assign onto the plugin class */
function getLaidBoardsMethods() {
  return {
    /** Take back the boards the last launch of this layout laid out; `laidBoardsReport` says what came of it.
     * @this {any} the plugin @param {string} [layoutId] this build's layout id (pasted; a test gives its own) */
    loadLaidBoards(layoutId = LAYOUT_ID) {
      this.laidBoardsStamp = getStamp(layoutId);
      this.laidBoardsReport = { count: 0, sizeKb: 0, parseMs: 0, reason: 'off' };
      if (!this.laidBoardsStamp || !hasLocalStorage(this.app)) return;
      try {
        const began = performance.now();
        const read = readStore(this.app.loadLocalStorage(LAID_BOARDS_KEY), this.laidBoardsStamp);
        const count = importLaidBoards(read.boards);
        const parseMs = Math.round((performance.now() - began) * TENTHS) / TENTHS;
        this.laidBoardsReport = { count, sizeKb: Math.round(read.sizeKb), parseMs, reason: read.reason };
      } catch (error) {
        this.laidBoardsReport.reason = 'error';
        console.error('Loom Personal: could not read the laid boards', error);
      }
    },

    /** Save the laid boards when there is a new one since the last load or save: one write.
     * @this {any} the plugin */
    keepLaidBoards() {
      const stamp = this.laidBoardsStamp;
      if (!stamp || !hasLocalStorage(this.app) || !hasUnsavedBoards()) return;
      try {
        const boards = listLaidBoards();
        this.app.saveLocalStorage(LAID_BOARDS_KEY, makeStore({ boards, stamp, keepWidths: KEEP_WIDTHS }));
        markBoardsSaved();
      } catch (error) {
        console.error('Loom Personal: could not keep the laid boards', error);
      }
    }
  };
}

module.exports = { LAID_BOARDS_KEY, getLaidBoardsMethods };
