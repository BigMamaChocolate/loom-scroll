// caps: none
// Bolts (onboarding): whether the start card shows, and what it saves after the person leaves it. Pure. One card:
// 'first' = shown, written by a device's first load; 'home' = shown, written by the command "Show the start card";
// 'done' = gone for good, '' = never started (a vault that had Loom before). The two shown words differ so a sync
// can tell them apart: 'first' never beats a 'done' saved on another device (newest-setting-wins.js), 'home' does.
// Older saves of the two retired later steps ('ai', 'sources') read as done: the card never comes back.

type FirstRunSaved = 'first' | 'home' | 'done' | '';
type FirstRunShown = 'home' | 'none';

const FIRST_RUN_START: FirstRunSaved = 'home';
const FIRST_RUN_BEGUN: FirstRunSaved = 'first';
const RETIRED_STEPS: string[] = ['ai', 'sources'];

/** @returns {string} 'home' or 'done' as saved (a retired step reads as done), '' for anything else (never started) */
function getCleanFirstRun(value: unknown): FirstRunSaved {
  if (value === 'first' || value === 'home' || value === 'done') return value;
  return typeof value === 'string' && RETIRED_STEPS.includes(value) ? 'done' : '';
}

/** @returns {string} 'home' while the card is open; finished or never started: 'none' */
function getStepToShow(saved: unknown): FirstRunShown {
  const step = getCleanFirstRun(saved);
  return step === 'home' || step === 'first' ? 'home' : 'none';
}

/** @returns {string} what to save after an action: 'leave' ends the card for good, 'again' brings it back */
function getStepAfter(saved: unknown, action: string): FirstRunSaved {
  const step = getCleanFirstRun(saved);
  if (action === 'again') return FIRST_RUN_START;
  if (action === 'leave') return step === 'home' || step === 'first' ? 'done' : step;
  return step;
}

/** @returns {boolean} true only for the first load of a vault that never had Loom: nothing saved yet */
function getIsFreshVault(parts: { hasLoomBefore: boolean; saved: unknown }): boolean {
  return !parts.hasLoomBefore && getCleanFirstRun(parts.saved) === '';
}

if (typeof module !== 'undefined')
  module.exports = { FIRST_RUN_START, FIRST_RUN_BEGUN, getCleanFirstRun, getStepToShow, getStepAfter, getIsFreshVault };
