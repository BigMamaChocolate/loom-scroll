// caps: none
// Shuttle (view-model) mapper `personal-zones` (channel zones; kinds meeting, loop, change): the zones of Home for the
// Personal vault: now, Next event, since you last looked, recent. An event is a note with type: event (or meeting) and
// a date:. The events that have happened (loomWorkMeetings.split) feed the open loops, so Now can show an old event's
// unchecked line; the next one to come is the Next event zone (loomWorkNextMeeting). With none coming there is no
// meeting card, and the page keeps the slot, saying "Nothing today". With an Apple calendar link saved (host.calendar)
// the Next event card (zone 'meeting') shows the calendar event instead when it comes before the next event note.
// Same cards of type 'zone' as work-zones (zones-map.ts).
// kit requires (dev/tools/to-modules.js)
const { getSpokenDate } = require('../../../bolts/src/zones/zones.js');
const { getTitleOfNote } = require('../../../bolts/src/text/note-names.ts');
const { isSourceNote } = require('../../../bolts/src/source-note/source-note.js');
const { loomWorkMeetings } = require('./meetings-map.ts');
const { loomWorkLoops } = require('./loops-map.ts');
const { loomWorkRecap } = require('./recap-map.ts');
const { loomWorkNowZone } = require('./now-zone-map.ts');
const { loomWorkNextMeeting } = require('./next-meeting-map.ts');
const { loomCalendarZone } = require('./calendar-zone-map.ts');
/** @param {{ data: { date: string, time: string } } | undefined} found the next event note @returns {number} ms */
function getNoteStart(found) {
  return found ? new Date(`${found.data.date}T${found.data.time || '00:00'}`).getTime() : Infinity;
}
const loomMapPersonalZones = {
  id: 'personal-zones',
  caps: [],
  host: 'personal',
  channel: 'zones',
  kinds: ['meeting', 'loop', 'change'],
  recentLimit: 4,
  /** @returns {object} one zone card */
  zoneCard(zone, value, now) {
    const recordId = 'zone:' + zone;
    return {
      id: recordId,
      key: recordId,
      type: 'zone',
      zone,
      value,
      source: 'Home',
      moment: 'other',
      paths: [],
      actions: [],
      stamp: now,
      findings: []
    };
  },
  present(findings, ctx) {
    const { now, host } = ctx;
    const { past, upcoming } = loomWorkMeetings.split(findings, now);
    const live = loomWorkLoops.live(findings, { now, past, decisions: ctx.decisions.all() });
    // (the changes read the first line of a timestamp-only note; the Now caption is told by it)
    const firstLines = {};
    for (const found of findings)
      if (found.kind === 'change' && found.data.line) firstLines[found.subject] = found.data.line;
    const choice = loomWorkNowZone.choose(host, now, live.resurfaced);
    const recap = loomWorkRecap.build(
      findings.filter((found) => found.kind === 'change'),
      host,
      { now, words: ctx.words.recap }
    );
    const opened = loomWorkNowZone
      .openNotes(host)
      .map((notePath) => host.noteMeta(notePath))
      .filter((note) => note && !isSourceNote(note));
    const recent = opened.slice(0, loomMapPersonalZones.recentLimit).map((note) => ({
      title: getTitleOfNote(note.basename, firstLines[note.path] || ''),
      when: getSpokenDate(note.mtime, now),
      path: note.path
    }));
    const since = Object.assign(loomMapPersonalZones.zoneCard('since', recap.card, now), {
      recapState: recap.recapState,
      recap: recap.recap
    });
    const noteNext = loomWorkNextMeeting.make(past, upcoming, now);
    const calendarNext = loomCalendarZone.makeNextFromHost(host.calendar, now);
    const first = loomCalendarZone.pickFirst(noteNext, getNoteStart(upcoming[0]), calendarNext);
    // (an event note that is the card gets the calendar's events from now on as its rows)
    const rows = first && first === noteNext ? loomCalendarZone.makeUpcomingFromHost(host.calendar, now) : [];
    const next = rows.length ? { ...first, events: rows } : first;
    return [
      Object.assign(
        loomMapPersonalZones.zoneCard(
          'now',
          loomWorkNowZone.make({ ...choice, lines: firstLines }, live.resurfaced, now),
          now
        ),
        // (the next notes in line: Home swaps one in when a tag card already shows Now's note)
        { nowNotes: loomWorkNowZone.alternatives(host, now, firstLines) }
      ),
      ...(next ? [loomMapPersonalZones.zoneCard('meeting', next, now)] : []),
      since,
      loomMapPersonalZones.zoneCard('recent', recent, now)
    ];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapPersonalZones };
