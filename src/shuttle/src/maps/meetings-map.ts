// caps: none
// kit requires (dev/tools/to-modules.js)
const { getIsoDate, getClock } = require('../../../bolts/src/zones/zones.js');
// Shuttle (view-model) helper: splits `meeting` findings into the ones that have happened and the ones to come, as
// zones.js did.
// Notes order is newest date first (the OLD comparator, kept so equal dates fall out the same). A meeting dated today
// with a time earlier
// than the clock has happened; with no time it stays upcoming. Upcoming is sorted by date + time.
const loomWorkMeetings = {
  /**
   * @param {{ kind: string, data: any }[]} findings Finding v1 list (any kinds; only kind `meeting` is used)
   * @param {number} now ms
   * @returns {{ past: object[], upcoming: object[] }}
   */
  split(findings, now) {
    const today = getIsoDate(now),
      clock = getClock(now);
    const meetings = findings
      .filter((finding) => finding.kind === 'meeting')
      .sort((first, second) => (first.data.date < second.data.date ? 1 : -1));
    const getHappened = (finding) =>
      finding.data.date < today || (finding.data.date === today && !!finding.data.time && finding.data.time < clock);
    const stamp = (finding) => finding.data.date + finding.data.time;
    return {
      past: meetings.filter(getHappened),
      upcoming: meetings
        .filter((finding) => !getHappened(finding))
        .sort((first, second) => (stamp(first) < stamp(second) ? -1 : 1))
    };
  }
};

if (typeof module !== 'undefined') module.exports = { loomWorkMeetings };
