// caps: notes-read
// Bolts (model) job `changes` (kind change; subject: the note path): notes added or changed in the last 30 days, newest
// first (cap 100).
// data: basename, mtime, ctime, and `line` (the note's first line) for a note named only by a timestamp. The mapper
// picks the ones after the user's last "Got it" and hands them to the kit's createRecap.
// Only a timestamp-named note is read (for its line); each finding's source hash is still of path and mtime.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { DAY_MS } = require('../zones/zones.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
/** @type {any} */
const noteNames = require('../text/note-names.ts');
/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobChanges = {
  id: 'changes',
  version: 2,
  by: 'rules',
  fresh: 'live',
  kinds: ['change'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted', 'day-started'],
  cap: 100,
  caps: ['notes-read'],
  reads: (note) => !!note.mtime,
  async run(ctx) {
    const since = ctx.now - ctx.conv.windows.changesDays * DAY_MS;
    const recent = ctx.notes.filter((note) => note.mtime >= since).sort((first, second) => second.mtime - first.mtime);
    const found = [];
    for (const note of recent) {
      /** @type {Record<string, any>} */
      const payload = { basename: note.basename, mtime: note.mtime, ctime: note.ctime || 0 };
      // (a timestamp-only name is told by the note's first line: only those notes are read)
      if (noteNames.getIsStampName(note.basename)) payload.line = noteNames.getNoteFirstLine(await ctx.read(note.path));
      found.push(
        makeLoomFinding(loomJobChanges, { kind: 'change', subject: note.path, note, data: payload, now: ctx.now })
      );
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobChanges };
