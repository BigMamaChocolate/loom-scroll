// caps: none
'use strict';
// Loom Personal's first-run wiring: writes `firstRun` once, on the first load of a fresh vault (the same moment the AI
// default is settled), and never works it out again. A vault that had Loom before is left without it. The same write
// sets `tutorialsPending`, so the tutorial notes are made once even when the first load is cut short or reloaded.
const { FIRST_RUN_BEGUN, getIsFreshVault } = require('../../../bolts/src/first-run/first-run-step.ts');

/** @returns {Promise<boolean>} true when this load started the first run (and saved it) */
async function startFirstRunOnce(parts) {
  const { settings, saved, save } = parts;
  const hasLoomBefore = !!saved && Object.keys(saved).length > 0; // the same test plugin.js uses for the AI default
  if (!getIsFreshVault({ hasLoomBefore, saved: settings.firstRun })) return false;
  settings.firstRun = FIRST_RUN_BEGUN; // (not 'home': this start is never stamped, so another device's 'done' wins)
  // (saved in the same write: the six tutorial notes are made once, then this is cleared)
  settings.tutorialsPending = true;
  await save();
  return true;
}

module.exports = { startFirstRunOnce };
