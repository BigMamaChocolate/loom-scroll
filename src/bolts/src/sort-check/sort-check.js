// caps: notes-read
// tags: on-demand
// Bolts (model) job `sort-check` (kind missing-label; subject: the note path): notes the cards would use, but that lack
// a label.
// data: { kind: 'meeting'|'project'|'person', needed: [labels the card does not show without], helpful: [labels the
// card shows less without] }.
// A note's kind is its `type`, else a folder hint (Meetings/, Projects/, People/) or a YYYY-MM-DD file name (a
// meeting). Only a list on screen; nothing is written.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { scanNote } = require('../zones/zones.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');

const isFilled = (value) =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && String(value).trim() !== '';

/** The kind of note a card would treat this as, or '' when it is none of them. */
function sortLoomKindOf(note, conv) {
  const typed = String(note.fm.type || '').toLowerCase();
  if (typed === conv.meeting.type || typed === conv.project.type || typed === conv.person.type) return typed;
  if (typed) return '';
  const hints = conv.sorting;
  if (hints.meetingFolder.test(note.path) || hints.datedName.test(note.basename)) return conv.meeting.type;
  if (hints.projectFolder.test(note.path)) return conv.project.type;
  if (hints.personFolder.test(note.path)) return conv.person.type;
  return '';
}

/** Which labels are missing, from the note's front matter and (for a meeting) its recap. */
function sortLoomMissing({ kind, note, conv, recap }) {
  const getMissing = (field) => !isFilled(note.fm[field]);
  const needed = [],
    helpful = [];
  if (!isFilled(note.fm.type)) needed.push('type');
  if (kind === conv.meeting.type) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(String(note.fm[conv.meeting.dateField] || ''))) needed.push('date');
    if (getMissing(conv.meeting.projectField)) helpful.push('project');
    if (getMissing('attendees')) helpful.push('attendees');
    if (!recap) helpful.push('recap');
  } else if (kind === conv.project.type) {
    if (getMissing('status')) helpful.push('status');
    if (getMissing(conv.project.coverField)) helpful.push('cover');
  } else if (getMissing(conv.person.roleField)) helpful.push('role');
  return { needed, helpful };
}

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobSortCheck = {
  id: 'sort-check',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['missing-label'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 500,
  caps: ['notes-read'],
  reads: (note, conv) =>
    !conv.skippedFolders.test(note.path) &&
    !conv.skippedNames.test(note.basename) &&
    !conv.sorting.engineFolders.test(note.path),
  async run(ctx) {
    const found = [];
    for (const note of ctx.notes) {
      if (!loomJobSortCheck.reads(note, ctx.conv)) continue;
      const kind = sortLoomKindOf(note, ctx.conv);
      if (!kind) continue;
      const isMeeting = kind === ctx.conv.meeting.type;
      const text = isMeeting ? await ctx.read(note.path) : undefined;
      const { needed, helpful } = sortLoomMissing({
        kind,
        note,
        conv: ctx.conv,
        recap: isMeeting ? scanNote(text).recap : ''
      });
      if (!needed.length && !helpful.length) continue;
      found.push(
        makeLoomFinding(loomJobSortCheck, {
          kind: 'missing-label',
          subject: note.path,
          note,
          text,
          data: { kind, needed, helpful },
          now: ctx.now
        })
      );
      if (found.length >= loomJobSortCheck.cap) break;
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobSortCheck, sortLoomKindOf, sortLoomMissing };
