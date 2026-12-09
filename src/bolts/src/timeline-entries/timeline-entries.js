// caps: notes-read
// Bolts (model) job `timeline` (kind timeline-entry; subject: "note path|date|text"): the dated list lines under a
// `## Timeline` heading of a project note (type project, or a note with a cover; "- 2026-11-02: first dry run"), oldest
// first. It makes no card: the contradictions job reads these findings to pick pairs, and the project view will show
// them. (The Novel's Chronicle
// in timeline/timeline.js lists eras and chapters, a different format, so it is not read here.)
// data: note (path), basename, date (YYYY-MM-DD), text (the words after the date), index (its place in the list).
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { getPlain } = require('../zones/zones.js');
const { getLoomNoteLines } = require('../note-lines/note-lines.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const TIMELINE_HEADING = /^#{1,6}\s+timeline\s*$/i;
const ANY_HEADING = /^#{1,6}\s/;
const DATED_ITEM = /^\s*[-*]\s+(\d{4})-(\d{2})-(\d{2})\s*(?::|-|–|—)\s*(.+?)\s*$/;
/** @type {import('../contracts/contracts-types.ts').Job & Record<string, any>} */
const loomJobTimeline = {
  id: 'timeline',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['timeline-entry'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 80,
  caps: ['notes-read'],
  reads: (note) => String(note.fm.type || '').toLowerCase() === 'project' || !!note.fm.cover,
  /** @returns {boolean} whether year, month and day name a real day */
  isRealDay(year, month, day) {
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  },
  /** @returns {{ date: string, text: string, number: number }[]} the dated entries under the Timeline heading */
  entriesOf(text) {
    const entries = [];
    let isInside = false;
    let isInCode = false;
    for (const line of getLoomNoteLines(text)) {
      if (/^\s*(```|~~~)/.test(line.text)) isInCode = !isInCode;
      if (isInCode) continue;
      if (TIMELINE_HEADING.test(line.text)) isInside = true;
      else if (ANY_HEADING.test(line.text)) isInside = false;
      const item = isInside ? DATED_ITEM.exec(line.text) : null;
      if (!item || !loomJobTimeline.isRealDay(Number(item[1]), Number(item[2]), Number(item[3]))) continue;
      entries.push({ date: `${item[1]}-${item[2]}-${item[3]}`, text: getPlain(item[4]), number: line.number });
    }
    return entries;
  },
  async run(ctx) {
    const found = [];
    for (const note of ctx.notes.filter((each) => loomJobTimeline.reads(each))) {
      const text = await ctx.read(note.path);
      loomJobTimeline.entriesOf(text).forEach((entry, index) => {
        found.push(
          makeLoomFinding(loomJobTimeline, {
            kind: 'timeline-entry',
            subject: note.path + '|' + entry.date + '|' + entry.text,
            note,
            text,
            data: { note: note.path, basename: note.basename, date: entry.date, text: entry.text, index },
            quotes: [{ text: entry.date + ': ' + entry.text, path: note.path, line: entry.number }],
            now: ctx.now
          })
        );
      });
    }
    return found.sort((first, second) => first.data.date.localeCompare(second.data.date));
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobTimeline };
