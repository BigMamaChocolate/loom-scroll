// caps: none
'use strict';
// Loom Personal's tutorial watcher: remembers how each note, the Scratch page and the settings looked, and names what
// the person just did when one of them changes. It holds no Obsidian objects (the wiring hands in plain facts), so it
// is tested in Node.
//   makeTutorialWatcher(parts) -> { seed, noteCreated, noteChanged, settingsSaved }
//   parts: { getCardTags(), getLabelTags(), getScratchPath(), isTutorialPath(path) }
//   seed({ notes, scratchText, settings })  notes = { path: cache } as now: the baseline all else is compared to
//   noteCreated(path)                       a file made after the baseline (only these may count as new)
//   noteChanged(path, text, cache) -> [signal]   the note changed; a note that was not there at the baseline and
//                                           was not made since is taken as it is (nothing ticks for old notes)
//   settingsSaved(settings) -> [signal]
// Notes in the tutorial folder never count (the tutorials are projects themselves, and their to-dos hold tags in code).
// Tested in Node: test/tutorial-watcher.test.js.
const { getNoteFacts } = require('../../../bolts/src/tutorials/note-facts.ts');
const { getNoteSignals } = require('../../../bolts/src/tutorials/note-signals.ts');
const { getScratchSignals } = require('../../../bolts/src/tutorials/scratch-signals.ts');
const { getSettingsFacts, getSettingsSignals } = require('../../../bolts/src/tutorials/settings-signals.ts');

/** @param {any} parts @returns {any} the watcher */
function makeTutorialWatcher(parts) {
  const known = new Map(); // path -> the note's facts at its last change
  const created = new Set();
  const state = { scratchText: '', settings: getSettingsFacts(null) };

  const readScratch = (text) => {
    const signals = getScratchSignals(state.scratchText, text, parts.getLabelTags());
    state.scratchText = text;
    return signals;
  };

  const readNote = (path, cache) => {
    const after = getNoteFacts(cache);
    const isKnown = known.has(path);
    const before = isKnown ? known.get(path) : null;
    known.set(path, after);
    if (!isKnown && !created.has(path)) return [];
    return getNoteSignals(before, after, parts.getCardTags());
  };

  return {
    seed({ notes, scratchText, settings }) {
      known.clear();
      created.clear();
      for (const path of Object.keys(notes)) known.set(path, getNoteFacts(notes[path]));
      state.scratchText = String(scratchText || '');
      state.settings = getSettingsFacts(settings);
    },
    noteCreated(path) {
      created.add(path);
    },
    noteChanged(path, text, cache) {
      if (parts.isTutorialPath(path)) return [];
      if (path === parts.getScratchPath()) return readScratch(String(text || ''));
      return readNote(path, cache);
    },
    settingsSaved(settings) {
      const after = getSettingsFacts(settings);
      const signals = getSettingsSignals(state.settings, after);
      state.settings = after;
      return signals;
    }
  };
}

module.exports = { makeTutorialWatcher };
