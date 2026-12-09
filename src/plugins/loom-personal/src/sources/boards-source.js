// caps: none
// Pinterest boards as a source: board art keeps its own mixed-in checkBoardArt (board-art-methods.js; Home calls it),
// so the controller only points at it. Nothing is started here.
// start(plugin) -> { checkBoardArt }, which calls the plugin's own
const { SOURCE_PAGE } = require('../../../../tapestry/src/settings/sources-boards-page.ts');

const BOARDS_SOURCE = {
  id: 'boards',
  start: (plugin) => ({ checkBoardArt: (...args) => plugin.checkBoardArt(...args) }),
  page: SOURCE_PAGE
};

if (typeof module !== 'undefined') module.exports = { BOARDS_SOURCE };
