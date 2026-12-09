// caps: network
'use strict';
// Loom Personal's board art: pictures for stand-in cards from the user's public Pinterest boards. Home asks
// checkBoardArt() when it opens; each board that is due (on, not checked today) is asked once through the injected
// fetch (Obsidian's requestUrl on a phone and a PC; tests pass saved fake feeds). Only the picture LINKS are
// remembered, as text in device state (settings.boardArt, one record per board: links, checkedOn, isFailed); no picture
// file is written anywhere and data.json is not touched (device keys never reach it, device-state.js). A check that
// fails keeps the remembered links and only marks the board "link not working".
// getBoardArtMethods(deps = { fetchText?, getToday? }) -> methods that the plugin class takes on (Object.assign onto
// its prototype), so `this` is the plugin.
// Run: node dev/loom/plugins/loom-personal/test/board-art-methods.test.js
const { getBoardFeedUrl } = require('../../../bolts/src/pinterest-board-link/pinterest-board-link.ts');
const { getFeedPictureLinks } = require('../../../bolts/src/pinterest-feed-pictures/pinterest-feed-pictures.ts');
const { getLargerPictureLink } = require('../../../bolts/src/pinterest-picture-size/pinterest-picture-size.ts');
const { getRememberedLinks } = require('../../../bolts/src/pinterest-remembered-links/pinterest-remembered-links.ts');
const { isBoardDue } = require('../../../bolts/src/pinterest-board-due/pinterest-board-due.ts');

const HTTP_OK = 200;
const IS_FEED = /<rss[\s>]/i;

/** @returns {string} today as YYYY-MM-DD, on this device's clock */
const getLocalToday = () => new Date().toLocaleDateString('en-CA');

/** @param {any} deps @returns {(url: string) => Promise<{ status: number, text: string }>} */
function getFetchText(deps) {
  if (typeof deps.fetchText === 'function') return deps.fetchText;
  return async (url) => {
    const { requestUrl } = require('obsidian');
    const reply = await requestUrl({ url, throw: false });
    return { status: reply.status, text: String(reply.text || '') };
  };
}

/**
 * Asks one board. Never throws.
 * @param {{ board: any, before: any, fetchText: Function, today: string }} ask the board, its record so far, the
 *   fetch and the day
 * @returns {Promise<any>} the board's new record: the old links stay whatever happens
 */
async function askBoard({ board, before, fetchText, today }) {
  const failed = { links: (before && before.links) || [], checkedOn: before && before.checkedOn, isFailed: true };
  const feedUrl = getBoardFeedUrl(board.link);
  if (!feedUrl) return failed;
  try {
    const reply = await fetchText(feedUrl);
    if (reply.status !== HTTP_OK || !IS_FEED.test(reply.text)) return failed;
    const fresh = getFeedPictureLinks(reply.text).map(getLargerPictureLink);
    return { links: getRememberedLinks(failed.links, fresh), checkedOn: today };
  } catch (error) {
    return failed;
  }
}

/** @param {{ fetchText?: Function, getToday?: () => string }} [deps] @returns {object} the board art methods */
function getBoardArtMethods(deps = {}) {
  return {
    // Checks every due board; true when something was saved (the caller draws Home again).

    /** @this {any} the plugin @returns {Promise<boolean>} */
    async checkBoardArt() {
      const today = (deps.getToday || getLocalToday)(),
        fetchText = getFetchText(deps),
        boards = Array.isArray(this.settings.artBoards) ? this.settings.artBoards : [];
      const state = { ...(this.settings.boardArt || {}) };
      let isChanged = false;
      for (const board of boards) {
        if (!isBoardDue(board, state[board.id] && state[board.id].checkedOn, today)) continue;
        state[board.id] = await askBoard({ board, before: state[board.id], fetchText, today });
        isChanged = true;
      }
      if (!isChanged) return false;
      this.settings.boardArt = state;
      await this.saveData(this.settings);
      return true;
    },

    // A remembered picture that failed to load is dropped from its board's list (the next check may bring it back).

    /** @this {any} the plugin @param {string} link @returns {Promise<void>} */
    async dropBoardPicture(link) {
      const state = { ...(this.settings.boardArt || {}) };
      for (const boardId of Object.keys(state))
        state[boardId] = { ...state[boardId], links: (state[boardId].links || []).filter((each) => each !== link) };
      this.settings.boardArt = state;
      await this.saveData(this.settings);
    }
  };
}

module.exports = { getBoardArtMethods };
