// caps: none
// The "one thing at a time" shell, from Worldkeeper's UI shell (S2-S5, checked in real Obsidian 2026-10-17). Pure, no
// Obsidian. Used by Worldkeeper; ready for Tucker, Dealer and Work Brain.
// This file keeps the shell's public names; each part lives in a file of its own:
//   shell-queue.ts      ShellQueue (features push cards, the panel shows ONE; Skip / Later / Not needed; at most 2 in a
//                       row from one source), shellNormalize, getShellCut, SHELL_LATER_AFTER
//   shell-features.ts   ShellFeatures (one on/off switch per registered feature), shellFeatures, shellOn, shellGate,
//                       shellFeaturesNormalize, shellFeaturesChanged
//   shell-dispatcher.ts shellDispatcher (every contract feature's button runs the same way, as one undo step),
//                       shellCtxOf
//   shell-classify.ts   shellClassify (ask, file, unsure, and find when given note titles), findShellNotes,
//                       shellFindSearch
// The places bar (Desk / World / Book) and its key mapping live in shuttle\src\loom-novel\novel-page-order.ts.
const { ShellQueue, normalizeShellMemory, getShellCut, SHELL_LATER_AFTER } = require('./shell-queue.ts');
const { makeShellContext, makeShellDispatcher } = require('./shell-dispatcher.ts');
const features = require('./shell-features.ts');
const { shellClassify, findShellNotes, findShellSearch } = require('./shell-classify.ts');

if (typeof module !== 'undefined')
  module.exports = {
    shellCtxOf: makeShellContext,
    shellDispatcher: makeShellDispatcher,
    ShellQueue,
    ShellFeatures: features.ShellFeatures,
    shellClassify,
    findShellNotes,
    shellFindSearch: findShellSearch,
    shellNormalize: normalizeShellMemory,
    shellFeaturesNormalize: features.normalizeShellFeatureSwitches,
    getShellCut,
    SHELL_LATER_AFTER,
    shellFeatures: features.getShellFeatures,
    shellOn: features.isShellFeatureOn,
    shellGate: features.makeShellGate,
    shellFeaturesChanged: features.refreshShellDashboards
  };
