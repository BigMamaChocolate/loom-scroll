// caps: notes-read
// Bolts (model) job `thin` (kind thin; subject: the note path): short notes (one or two body lines) outside Meetings,
// Inbox and Attachments.
// Looks only at the 60 newest such notes, newest first (conv.scanLimits.thin), as zones.js did. data: basename,
// bodyLines, mtime, images.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { scanNote, getIsMeeting } = require('../zones/zones.js');
const { isSourceNote, isScreenshotText } = require('../source-note/source-note.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
/** A note with this many lines of its own, or fewer, is thin. */
const THIN_MAX_LINES = 2;
/**
 * A task note (type: task) is a task on the Next task card, not a thin note.
 * @param {string} text
 */
const isTaskNote = (text) => /^---\r?\n(?:[^\n]*\n)*?type:[ \t]*task[ \t]*\r?\n/.test(text);
/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobThin = {
  id: 'thin',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['thin'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 60,
  caps: ['notes-read'],
  reads: (note, conv) =>
    !getIsMeeting(note) &&
    !isSourceNote(note, conv) &&
    !conv.skippedFolders.test(note.path) &&
    !conv.skippedNames.test(note.basename),
  async run(ctx) {
    const pool = ctx.notes
      .filter((note) => loomJobThin.reads(note, ctx.conv))
      .sort((first, second) => second.mtime - first.mtime)
      .slice(0, ctx.conv.scanLimits.thin);
    const found = [];
    for (const note of pool) {
      const text = await ctx.read(note.path);
      if (isScreenshotText(text) || isTaskNote(text)) continue;
      const scan = scanNote(text);
      if (scan.bodyLines < 1 || scan.bodyLines > THIN_MAX_LINES) continue;
      const payload = { basename: note.basename, bodyLines: scan.bodyLines, mtime: note.mtime, images: scan.images };
      const finding = { kind: 'thin', subject: note.path, note, text, data: payload, now: ctx.now };
      found.push(makeLoomFinding(loomJobThin, finding));
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobThin };
