// caps: none
// Shuttle (view-model) helper: the open loops of Work Home from `loop` findings, and which one the Now zone shows
// (zones.js 151-160 and 182-194).
//   live(findings, { now, past, decisions }) -> { plain, resurfaced }; entries are { key, finding, meeting, ageDays }.
//     past = the past meetings from loomWorkMeetings.split (only the newest 40 count); decisions = decisions.all().
//   nowChoice({ now, notes, lastOpen }, resurfaced) -> { leftN, usesLoop }
//     leftN = the first lastOpen path that is a note (or undefined); usesLoop = the key of the oldest resurfaced loop
//     when Now shows it, else null.
//     Now shows leftN when it was touched less than freshDays ago, else the oldest resurfaced loop, else leftN.
// kit requires (dev/tools/to-modules.js)
const { DAY_MS, RESURFACE_DAYS, getIsoDate } = require('../../../bolts/src/zones/zones.js');
const { loomWorkAway } = require('./away-map.ts');
const loomWorkLoops = {
  pastLimit: 40,
  freshDays: 2,
  live(findings, ctx) {
    const today = new Date(getIsoDate(ctx.now) + 'T00:00:00').getTime();
    const okFor = loomWorkAway.okFor(ctx.decisions, ctx.now);
    const byNote = new Map();
    for (const finding of findings.filter((item) => item.kind === 'loop')) {
      if (!byNote.has(finding.data.path)) byNote.set(finding.data.path, []);
      byNote.get(finding.data.path).push(finding);
    }
    const entries = [];
    for (const meeting of ctx.past.slice(0, loomWorkLoops.pastLimit)) {
      const ageDays = Math.floor((today - new Date(meeting.data.date + 'T00:00:00').getTime()) / DAY_MS);
      for (const finding of byNote.get(meeting.subject) || [])
        entries.push({ key: 'loop:' + finding.subject, finding, meeting, ageDays });
    }
    const alive = entries.filter((entry) => okFor(entry.key));
    return {
      plain: alive
        .filter((entry) => entry.ageDays < RESURFACE_DAYS)
        .sort((first, second) => first.ageDays - second.ageDays),
      resurfaced: alive
        .filter((entry) => entry.ageDays >= RESURFACE_DAYS)
        .sort((first, second) => second.ageDays - first.ageDays)
    };
  },
  nowChoice(ctx, resurfaced) {
    const byPath = new Map((ctx.notes || []).map((note) => [note.path, note]));
    const leftN = (ctx.lastOpen || []).map((path) => byPath.get(path)).find(Boolean);
    if (leftN && ctx.now - leftN.mtime < loomWorkLoops.freshDays * DAY_MS) return { leftN, usesLoop: null };
    if (resurfaced.length) return { leftN, usesLoop: resurfaced[0].key };
    return { leftN, usesLoop: null };
  }
};

if (typeof module !== 'undefined') module.exports = { loomWorkLoops };
