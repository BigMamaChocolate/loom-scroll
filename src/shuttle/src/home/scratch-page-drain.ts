// caps: notes-read, notes-write
// Shuttle (mapping): the phone drain's target over the Scratch page (S13, one way in): a hub-shaped target for
// movePhoneInbox. write(name, text) adds the capture as a thought stamped with the capture time (read from the file
// name) and the source "phone", and THROWS when the page write fails, so the drain leaves the capture where it is.
// Capture fields that map to the stamp: the time (file name), the source (phone) and, when a Shortcut wrote them in the
// capture's front matter, place, song, focus and event (the stamp's phoneEvent). Format: capture-record.js (bolts).
// Both Loom Personal (on a PC with it) and Loom-Pages (on its own) fold captures in through this one file.
// `host` is { app, settings, engineOn? }: Loom Personal's plugin, or Loom-Pages' stand-in for it.
// Test: test/home/scratch-page-drain.test.js
const { makeScratchPageFiles } = require('./scratch-page-files.ts');
const { getWordsWithLink } = require('./scratch-page-paste.ts');
const { applyCaptureMark } = require('./scratch-capture-label.ts');
const { getCleanScratchLabels, getLabelTags } = require('../look/scratch-labels-settings.ts');
const { getCaptureTime } = require('../../../bolts/src/phone-inbox/phone-inbox.ts');
const { splitCaptureThought } = require('../../../bolts/src/phone-inbox/capture-sub-bullets.ts');
const { parseCaptureRecord, getCaptureFacts } = require('../../../bolts/src/phone-inbox/capture-record.js');

const { getScratchPageOf, getFoldersOf } = require('../look/folders-settings.ts');

/** The page files for folding a phone capture in: the labels from settings and the engine hand-over, so a labelled
 * capture is sent on to intake just as a thought labelled on the PC.
 * @param {any} host @param {Date} [moment] the time the capture was written
 * @param {any} [runQueued] how a page change takes its turn (the page queue when not given) */
function makeDrainFiles(host, moment, runQueued) {
  const names = getCleanScratchLabels(host.settings && host.settings.scratchLabels);
  return makeScratchPageFiles({
    adapter: host.app.vault.adapter,
    runQueued,
    pagePath: getScratchPageOf(host.settings),
    folders: getFoldersOf(host.settings),
    now: moment ? () => moment : undefined,
    labelTags: getLabelTags(names),
    shouldUseEngine: true,
    isEngineOn: () => typeof host.engineOn !== 'function' || host.engineOn()
  });
}

/** @param {any} host the phone drain's target when no hub folder sits beside the vault
 * @param {{ runQueued?: any }} [options] for a caller already inside a page queue job (Loom-Pages' waiting line); the
 * drain itself gives none, so each write takes its own turn */
function makePageDrainTarget(host, options: { runQueued?: any } = {}) {
  return {
    exists: () => false, // (a capture is a thought, not a file: no name can be taken)
    async write(name, text) {
      const captured = getCaptureTime(name) || undefined;
      const record = parseCaptureRecord(text); // (the Shortcut's place, song, focus and event ride in its front matter)
      const files = makeDrainFiles(host, captured, options.runQueued);
      const { words, points } = splitCaptureThought(record.text); // (the sub-bullets typed under it come with it)
      const done = await files.addThought({
        text: getWordsWithLink(words),
        subs: points, // (a bare address becomes the link a PC paste makes)
        facts: getCaptureFacts(record),
        at: captured,
        captureName: name
      });
      if (!done.ok) throw new Error(done.error);
      // (the label picked on the phone; a failure throws too, so the capture stays and the retry finishes the job)
      const marked = await applyCaptureMark(files, name, {
        label: record.label || null,
        isDone: record.isDone ?? null
      });
      if (!marked.ok) throw new Error(marked.error);
    }
  };
}

if (typeof module !== 'undefined') module.exports = { makePageDrainTarget };
