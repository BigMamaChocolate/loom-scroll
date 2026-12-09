// caps: none
// kit requires (dev/tools/to-modules.js)
const { getPlain, getSpokenDate } = require('../../../bolts/src/zones/zones.js');
const { getFromLine } = require('../../../bolts/src/text/note-names.ts');
// Shuttle (view-model) helper: the open-loop cards of the Work Home feed (zones.js 235-258): the two newest plain loops
// (one "verbal" at most,
// something YOU said), then one resurfaced loop that the Now zone does not already show.
//   cards(live, usesLoop, now) -> [card] in the old card shape; live = loomWorkLoops.live(...), usesLoop = the key Now
//   shows (or null).
const loomWorkFeedLoops = {
  plainLimit: 2,
  dayOf: (entry) => new Date(entry.meeting.data.date + 'T12:00:00').getTime(),
  /** @returns {object} a card for something you said in a meeting */
  verbal(entry, now) {
    const body = entry.finding.data.said;
    const title = getPlain(entry.meeting.data.basename.replace(/^\d{4}-\d{2}-\d{2}\s+/, ''));
    return {
      id: entry.key,
      type: 'verbal',
      moment: 'loop',
      shape: 'teal',
      size: 'narrow',
      source: 'Open loops',
      tag: 'Verbal',
      from: 'You said it in ' + title + ', ' + getSpokenDate(loomWorkFeedLoops.dayOf(entry), now),
      quote: body.charAt(0).toUpperCase() + body.slice(1) + (/[.!?]$/.test(body) ? '' : '.'),
      loop: { path: entry.meeting.subject, raw: entry.finding.data.raw },
      paths: [entry.meeting.subject],
      actions: [
        { id: 'done', label: "It's sent", style: 'solid' },
        { id: 'open', label: 'Open note', style: 'line', path: entry.meeting.subject }
      ]
    };
  },
  plain(entry, now) {
    const path = entry.meeting.subject;
    return {
      id: entry.key,
      type: 'loop',
      moment: 'loop',
      shape: 'plain',
      size: 'wide',
      source: 'Open loops',
      from: getFromLine(getPlain(entry.meeting.data.basename), now),
      quote: entry.finding.data.text,
      sub: 'Still unchecked in that note.',
      loop: { path, raw: entry.finding.data.raw },
      paths: [path],
      actions: [
        { id: 'open', label: 'Open note', style: 'solid', path },
        { id: 'done', label: "It's done", style: 'line' }
      ]
    };
  },
  resurfaced(entry, now) {
    const path = entry.meeting.subject;
    return {
      id: entry.key,
      type: 'resurfaced',
      moment: 'loop',
      shape: 'teal',
      size: 'narrow',
      source: 'Open loops',
      tag: 'Open loops · resurfaced',
      quote: entry.finding.data.text,
      sub: 'From the note of ' + getSpokenDate(loomWorkFeedLoops.dayOf(entry), now) + '. Still open?',
      loop: { path, raw: entry.finding.data.raw },
      paths: [path],
      actions: [
        { id: 'keep', label: 'Still open', style: 'solid' },
        { id: 'done', label: "It's done", style: 'line' }
      ]
    };
  },
  cards(live, usesLoop, now) {
    const out = [];
    let isVerbalDone = false;
    for (const entry of live.plain.slice(0, loomWorkFeedLoops.plainLimit)) {
      const verbal = !isVerbalDone && entry.finding.data.me;
      isVerbalDone = isVerbalDone || !!verbal;
      out.push(verbal ? loomWorkFeedLoops.verbal(entry, now) : loomWorkFeedLoops.plain(entry, now));
    }
    const again = live.resurfaced.find((entry) => entry.key !== usesLoop);
    if (again) out.push(loomWorkFeedLoops.resurfaced(again, now));
    return out;
  }
};

if (typeof module !== 'undefined') module.exports = { loomWorkFeedLoops };
