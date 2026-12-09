// caps: notes-read
// Bolts (model) job `recap-names` (kind recap; subject: "week"): the names behind the Look back card: meetings dated in
// the last seven days that have a `## Recap` line, and projects changed in those days. With conv.frontMatterMarks
// (Personal) an event counts only with the front matter tag `recap`; its words are the opening line of its body.
// data: meetings [{ name, path, date, recap }] newest first, projects [{ name, path, mtime }] newest first, latest
// (the date of the newest item, YYYY-MM-DD). One finding, or none when there is nothing to name. Sources: every cited
// note (by the hash of its text and its mtime); quotes: each recap line.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { getHasFrontMatterTag } = require('../front-matter-tag/front-matter-tag.js');
const {
  scanNote,
  getIsMeeting,
  getIsProject,
  getMeetDate,
  getIsoDate,
  getPlain,
  DAY_MS,
  LOOK_BACK_DAYS
} = require('../zones/zones.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { loomHash } = require('../hash/hash.ts');
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}\s+/;
// (a table with no marks, Work, keeps every event; the note's `## Recap` heading is read there)
/** @param {any} note @param {any} conv @returns {boolean} */
const getIsRecapEvent = (note, conv) =>
  getIsMeeting(note) && (!(conv && conv.frontMatterMarks) || getHasFrontMatterTag(note, conv.frontMatterMarks.recap));
/** @type {import('../contracts/contracts-types.ts').Job<Record<string, any>>} */
const loomJobRecapNames = {
  id: 'recap-names',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['recap'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted', 'day-started'],
  cap: 1,
  caps: ['notes-read'],
  reads: (note, conv) => getIsRecapEvent(note, conv) || getIsProject(note),
  async run(ctx) {
    const since = ctx.now - LOOK_BACK_DAYS * DAY_MS;
    const [fromDate, today] = [getIsoDate(since), getIsoDate(ctx.now)];
    const meetings = [];
    const sources = [];
    for (const note of ctx.notes.filter((/** @type {any} */ each) => getIsRecapEvent(each, ctx.conv))) {
      const date = getMeetDate(note);
      if (date < fromDate || date > today) continue;
      const text = await ctx.read(note.path);
      const scanned = scanNote(text);
      const recap = ctx.conv && ctx.conv.frontMatterMarks ? scanned.first : scanned.recap;
      if (!recap) continue;
      const name = getPlain(note.basename.replace(DATE_PREFIX, ''));
      meetings.push({ name, path: note.path, date, recap });
      sources.push({ path: note.path, hash: loomHash(text), mtime: note.mtime || 0 });
    }
    const projects = ctx.notes
      .filter((note) => getIsProject(note) && note.mtime >= since && note.mtime <= ctx.now)
      .sort((first, second) => second.mtime - first.mtime)
      .map((note) => ({ name: getPlain(note.basename), path: note.path, mtime: note.mtime }));
    // (the hash of the note's own text, as the store compares it: any other hash reads as "changed" and the finding
    // is dropped as stale)
    for (const project of projects)
      sources.push({ path: project.path, hash: loomHash(await ctx.read(project.path)), mtime: project.mtime });
    if (!meetings.length && !projects.length) return [];
    meetings.sort((first, second) => second.date.localeCompare(first.date));
    const dates = meetings.map((meeting) => meeting.date).concat(projects.map((project) => getIsoDate(project.mtime)));
    const found = makeLoomFinding(loomJobRecapNames, {
      kind: 'recap',
      subject: 'week',
      note: { path: (meetings[0] || projects[0]).path, mtime: 0 },
      data: { meetings, projects, latest: dates.sort().pop() },
      quotes: meetings.map((meeting) => ({ text: meeting.recap, path: meeting.path })),
      now: ctx.now
    });
    found.sources = sources;
    return [found];
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobRecapNames };
