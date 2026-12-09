// caps: notes-read, notes-write
// Loom Personal's Home card action that changes something: ticking an open loop in its note. Dealer's cards are gone
// from Loom Personal; dealerDeck and dealerAct stay as empty answers because shared Home wiring still asks for them.
// getLoopAndDealerMethods() returns methods that the plugin class takes on (Object.assign onto its prototype), so
// `this` is the plugin.
'use strict';
const { getWhNotify, getWhTickedNotice } = require('../../../tapestry/src/settings/notices.ts');
const { getWhTickLoopText, getWhUntickLoopText } = require('../../../bolts/src/work-plugin-rules/work-plugin-rules.ts');

/** @returns {object} the loop and Dealer methods, for Object.assign onto the plugin class */
function getLoopAndDealerMethods() {
  return {
    // "It's done" on an open loop ticks the line in its note ("- [ ]" to "- [x]"). The notice has an Undo that puts it
    // back.
    /** @this {any} the plugin */
    tickLoop: async function (loop) {
      const vault = this.app.vault,
        file = vault.getAbstractFileByPath(loop.path);
      if (!file || !vault.process) {
        getWhNotify('That note could not be opened to tick the line.');
        return false;
      }
      let isChanged = false;
      await vault.process(file, (text) => {
        const next = getWhTickLoopText(text, loop);
        if (next === null) return text;
        isChanged = true;
        return next;
      });
      if (!isChanged) {
        getWhNotify('That line has changed in its note, so nothing was ticked.');
        return false;
      }
      getWhTickedNotice(async () => {
        await vault.process(file, (text) => getWhUntickLoopText(text, loop));
        this.refreshHomes();
      });
      return true;
    },

    // No Dealer deck in Loom Personal: the shared Home wiring asks for the deck and finds none (no Dealer cards), and
    // acting on a card that is not there changes nothing.

    /** @returns {null} no deck */
    dealerDeck() {
      return null;
    },

    /** @returns {Promise<boolean>} true: there is no card to act on */
    async dealerAct() {
      return true;
    }
  };
}

module.exports = { getLoopAndDealerMethods };
