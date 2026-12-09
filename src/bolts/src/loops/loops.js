// caps: notes-read
// Bolts (model) job `loops` (kind loop; subject: "path|line text"): one finding per unchecked "- [ ]" line of a meeting
// note.
// data: path, basename, raw, text, date (the meeting's), me (the line starts "me:" / "i:"), said (the words after it,
// else '').
// Newest meetings first, so cap 600 drops the oldest lines. Which meetings count as "happened" (the newest 40) and the
// age are the mapper's job.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { scanNote, getIsMeeting, getMeetDate } = require('../zones/zones.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { getHasFrontMatterTag } = require('../front-matter-tag/front-matter-tag.js');
// With conv.frontMatterMarks (Personal) an event feeds Open loops only with the front matter tag `loop`, and a "me:"
// line is a plain open loop, no longer read as something you said. A table without marks (Work) is read as before.
/** @param {any} note @param {any} conv @returns {boolean} */
const getIsLoopEvent = (note, conv) =>
  getIsMeeting(note) && (!(conv && conv.frontMatterMarks) || getHasFrontMatterTag(note, conv.frontMatterMarks.loop));
/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobLoops = {
  id: 'loops',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['loop'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted', 'day-started'],
  cap: 600,
  caps: ['notes-read'],
  reads: (note, conv) => getIsLoopEvent(note, conv),
  async run(ctx) {
    const found = [];
    const isPlainOnly = !!ctx.conv.frontMatterMarks;
    for (const note of ctx.notes.filter((/** @type {any} */ each) => getIsLoopEvent(each, ctx.conv))) {
      const text = await ctx.read(note.path);
      const date = getMeetDate(note);
      for (const line of scanNote(text).loops) {
        const voiced = isPlainOnly ? null : ctx.conv.meeting.mePrefix.exec(line.text);
        const payload = {
          path: note.path,
          basename: note.basename,
          raw: line.raw,
          text: line.text,
          date,
          me: !!voiced,
          said: voiced ? voiced[1].trim() : ''
        };
        found.push(
          makeLoomFinding(loomJobLoops, {
            kind: 'loop',
            subject: note.path + '|' + line.text,
            note,
            text,
            data: payload,
            now: ctx.now
          })
        );
      }
    }
    return found.sort((first, second) =>
      first.data.date < second.data.date ? 1 : first.data.date > second.data.date ? -1 : 0
    );
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobLoops };
