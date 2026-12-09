// caps: none
'use strict';
// Loom Personal's start card wiring: what the card's one button does, how the card leaves, and the command "Show the
// start card".
//   makeStartCard(parts)    the card's hands: getCard(), press(), leave(), showAgain() (parts: plain functions)
//   startStartCard(plugin)  sets plugin.startCard (Home reads it) and adds the command
// press() leaves the card for good and makes the example note when it is missing; it returns the note's path for
// Home to open (null when the note could not be made: the card has left all the same). leave() is the same without
// the note (the person used the box). The card is redrawn gone first, then saved. Neither checks anything else.
// Tested in Node: test/start-card-wiring.test.js.
const { getStepAfter } = require('../../../bolts/src/first-run/first-run-step.ts');
const { getStartCard } = require('../../../shuttle/src/home/start-card-model.ts');
const { ensureStartNote } = require('./start-note.js');
const { getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');

/** @param {any} parts {settings, save, makeNote, redraw}
 * @returns {{getCard: Function, press: Function, leave: Function, showAgain: Function}} the card's hands */
function makeStartCard(parts) {
  const { settings, save, makeNote, redraw } = parts;
  const getCard = () => getStartCard(settings.firstRun);
  const setStep = async (step) => {
    settings.firstRun = step;
    redraw(); // (before the save: a slow or failed save must not leave the card on the screen)
    await save();
  };
  const leave = async () => {
    if (!getCard()) return;
    await setStep(getStepAfter(settings.firstRun, 'leave'));
  };
  return {
    getCard,
    leave,
    /** @returns {Promise<string | null>} the example note's path, or null when the card was not showing */
    async press() {
      if (!getCard()) return null;
      let path = null;
      try {
        path = await makeNote();
      } catch (error) {
        // (the card still ends: a note that cannot be made, e.g. its name is taken, must not keep it up forever)
        console.error('Loom: the start card note was not made', error);
      }
      await leave();
      return path;
    },
    async showAgain() {
      await setStep(getStepAfter(settings.firstRun, 'again'));
    }
  };
}

/** Every open Home is drawn again (the card changed). */
function makeRedrawHomes(plugin) {
  return () => {
    for (const leaf of plugin.app.workspace.getLeavesOfType('work-assistant-home'))
      if (leaf.view && leaf.view.drawFeed) leaf.view.drawFeed();
  };
}

/** @param {any} plugin sets plugin.startCard and adds the command "Show the start card" (brings the card back) */
function startStartCard(plugin) {
  const card = makeStartCard({
    settings: plugin.settings,
    save: () => plugin.saveData(plugin.settings),
    makeNote: () => ensureStartNote(plugin.app.vault, getFoldersOf(plugin.settings).startHere),
    redraw: makeRedrawHomes(plugin)
  });
  Object.assign(plugin, { startCard: card });
  plugin.addCommand({
    id: 'show-start-card',
    name: 'Show the start card',
    callback: async () => {
      await card.showAgain();
      await plugin.openHome();
    }
  });
  return card;
}

module.exports = { makeStartCard, startStartCard };
