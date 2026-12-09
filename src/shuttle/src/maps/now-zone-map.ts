// caps: none
// Shuttle (view-model) helper: the Now zone of Work Home (zones.js 182-194).
//   choose(host, now, resurfaced) -> { leftN, usesLoop }: loomWorkLoops.nowChoice over the host's last-open notes.
//   make(choice, resurfaced, now) -> the zone object or null. The oldest resurfaced loop when Now shows it, else the
//   last note you touched.
// kit requires (dev/tools/to-modules.js)
const { DAY_MS, getSpokenDate, showTime, getClock } = require('../../../bolts/src/zones/zones.js');
const { loomWorkLoops } = require('./loops-map.ts');
const { getIsStampName, getTitleOfNote } = require('../../../bolts/src/text/note-names.ts');
const { getFolderPattern } = require('../../../bolts/src/folder-names/folder-names.ts');
const ALTERNATIVES = 6;
/** (the workspace's last-open list holds pictures and other files too; only notes count, and the tutorial notes in
 *  Start here folder are never "where you left off") */
const getOpenNotes = (host) => {
  const start = getFolderPattern(host.startFolder || 'Start here', 'i');
  return (host.lastOpen || []).filter((notePath) => /\.md$/i.test(notePath) && !start.test(notePath));
};
const loomWorkNowZone = {
  /** The notes Now and Recent draw from, newest first: notes only, tutorial notes left out. */
  openNotes: getOpenNotes,
  choose(host, now, resurfaced) {
    const lastOpen = getOpenNotes(host);
    const notes = lastOpen.map((notePath) => host.noteMeta(notePath)).filter(Boolean);
    return loomWorkLoops.nowChoice({ now, notes, lastOpen }, resurfaced);
  },
  /** The next notes in line as Now zone values (lines = first lines by path): Home swaps in the first one that no tag
   *  card already shows, so Now is never empty and no note is on Home twice. */
  alternatives(host, now, lines) {
    return getOpenNotes(host)
      .map((notePath) => host.noteMeta(notePath))
      .filter(Boolean)
      .slice(0, ALTERNATIVES)
      .map((note) => loomWorkNowZone.make({ leftN: note, usesLoop: null, lines }, [], now));
  },
  /**
   * @param {{ leftN?: { basename: string, mtime: number, path: string }, usesLoop: string|null }} choice
   * @param {{ finding: any, meeting: any }[]} resurfaced
   * @param {number} now ms
   * (choice.lines: the first line of a note by path, what the changes found for timestamp-only names)
   */
  make(choice, resurfaced, now) {
    const lines = choice.lines || {};
    const note = choice.leftN;
    if (choice.usesLoop) {
      const loop = resurfaced[0];
      const when = getSpokenDate(new Date(loop.meeting.data.date + 'T12:00:00').getTime(), now);
      return {
        label: 'Now · still open?',
        text: loop.finding.data.text,
        when: 'From the note of ' + when,
        path: loop.meeting.subject
      };
    }
    if (!note) return null;
    // (a caption is the note's title or nothing: a timestamp-only name gives way to the first line, never shows itself)
    const title = getTitleOfNote(note.basename, lines[note.path] || ''),
      isFileName = getIsStampName(note.basename) && title === note.basename,
      stopped = (isFileName ? '' : title + (/[.…]$/.test(title) ? ' ' : '. ')) + 'You stopped here.';
    const ago = 'Last touched ' + getSpokenDate(note.mtime, now).toLowerCase();
    const isFresh = now - note.mtime < loomWorkLoops.freshDays * DAY_MS;
    return {
      label: 'Now · where you left off',
      text: stopped,
      when: isFresh ? ago + ' at ' + showTime(getClock(note.mtime)) : ago,
      path: note.path
    };
  }
};

if (typeof module !== 'undefined') module.exports = { loomWorkNowZone };
