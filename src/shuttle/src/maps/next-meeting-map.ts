// caps: none
// kit requires (dev/tools/to-modules.js)
const { getPlain, getSpokenDate, showTime, getClip, getIsoDate } = require('../../../bolts/src/zones/zones.js');
// Shuttle (view-model) helper: the Next event zone of Home (zones.js 196-212): three calm lines from meeting
// findings only.
// make(past, upcoming, now) -> the zone object or null; past / upcoming come from loomWorkMeetings.split.
const loomWorkNextMeeting = {
  lineLimit: 3,
  lastTimeChars: 110,
  stillOpenChars: 90,
  agendaChars: 100,
  /**
   * @param {{ subject: string, data: any }[]} past
   * @param {{ subject: string, data: any }[]} upcoming
   * @param {number} now ms
   */
  make(past, upcoming, now) {
    const next = upcoming[0];
    if (!next) return null;
    const earlier = past.find(
      (each) =>
        each.subject !== next.subject &&
        each.data.date < next.data.date &&
        each.data.project &&
        each.data.project === next.data.project
    );
    const lines = [];
    if (earlier) {
      if (earlier.data.recap)
        lines.push('Last time: ' + getClip(earlier.data.recap, loomWorkNextMeeting.lastTimeChars));
      if (earlier.data.loops.length)
        lines.push('Still open from then: ' + getClip(earlier.data.loops[0].text, loomWorkNextMeeting.stillOpenChars));
    }
    if (next.data.agenda) lines.push('Planned: ' + getClip(next.data.agenda, loomWorkNextMeeting.agendaChars));
    const noon = new Date(next.data.date + 'T12:00:00').getTime();
    const day = next.data.date === getIsoDate(now) ? '' : getSpokenDate(noon, now) + ' · ';
    const label = 'Next event · ' + day + (next.data.timeRaw ? showTime(next.data.timeRaw) : next.data.date);
    return {
      label,
      title: getPlain(next.data.basename.replace(/^\d{4}-\d{2}-\d{2}\s+/, '')),
      lines: lines.slice(0, loomWorkNextMeeting.lineLimit),
      path: next.subject
    };
  }
};

if (typeof module !== 'undefined') module.exports = { loomWorkNextMeeting };
