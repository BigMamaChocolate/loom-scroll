// caps: notes-read
// Bolts (model) job `meetings` (kind meeting; subject: the note path): one finding per event note (type: event or
// meeting, with a date:), with what Home says about it.
// data: basename, folder, date, time ("HH:MM" or ''), timeRaw (as written), project (plain lower-case key), recap,
// agenda,
// loops [{ text, raw }] (the unchecked lines), images (links the note embeds). Whether a meeting has "happened" is the
// mapper's job (it needs `now`).
// Findings come back in the order of the notes, so the mapper sorts them exactly as zones.js did; cap 500 keeps the
// first 500 in that order.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { scanNote, getIsMeeting, getProjectKey, getTimeOf, getFolderOf, getMeetDate } = require('../zones/zones.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobMeetings = {
  id: 'meetings',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['meeting'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 500,
  caps: ['notes-read'],
  reads: (note) => getIsMeeting(note),
  async run(ctx) {
    const found = [];
    for (const note of ctx.notes) {
      const text = await ctx.read(note.path);
      const scan = scanNote(text);
      const payload = {
        basename: note.basename,
        folder: getFolderOf(note.path),
        date: getMeetDate(note),
        time: getTimeOf(note.fm.time),
        timeRaw: note.fm.time || '',
        project: getProjectKey(note.fm.project),
        recap: scan.recap,
        agenda: scan.agenda,
        loops: scan.loops,
        images: scan.images
      };
      found.push(
        makeLoomFinding(loomJobMeetings, {
          kind: 'meeting',
          subject: note.path,
          note,
          text,
          data: payload,
          now: ctx.now
        })
      );
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobMeetings };
