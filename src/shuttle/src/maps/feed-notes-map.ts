// caps: none
// kit requires (dev/tools/to-modules.js)
const { getPlain, getSpokenDate, getClip } = require('../../../bolts/src/zones/zones.js');
const { getFromLine } = require('../../../bolts/src/text/note-names.ts');
// Shuttle (view-model) helper: the feed cards that come from one note each (zones.js 223-233, 260-284).
//   filed(past, now) -> the card for the latest meeting that has happened, or null.
//   thin(findings, okFor) -> [the first thin-note card not put away]; words(findings, okFor) -> [up to two word cards].
// okFor(id) is loomWorkAway.okFor; a word's text is marked as seen BEFORE the away check, as zones.js did.
const loomWorkFeedNotes = {
  wordLimit: 2,
  wordChars: 90,
  recapChars: 200,
  filed(past, now) {
    const meeting = past[0];
    if (!meeting) return null;
    const payload = meeting.data;
    const said = payload.recap || '';
    return {
      id: 'meet:' + meeting.subject,
      type: 'meeting',
      moment: 'changed',
      shape: 'plain',
      size: 'wide',
      tone: 'shell',
      source: 'Events',
      tag: 'Events · filed',
      from: getFromLine(getPlain(payload.basename), now),
      title: getPlain(payload.basename.replace(/^\d{4}-\d{2}-\d{2}\s+/, '')),
      text: said ? getClip(said, loomWorkFeedNotes.recapChars) : '',
      sub: 'Event on ' + getSpokenDate(new Date(payload.date + 'T12:00:00').getTime(), now) + '.',
      actions: [{ id: 'open', label: 'Open note', style: 'solid', path: meeting.subject }],
      paths: [meeting.subject]
    };
  },
  thin(findings, okFor) {
    for (const found of findings.filter((each) => each.kind === 'thin')) {
      const recordId = 'thin:' + found.subject;
      if (!okFor(recordId)) continue;
      return [
        {
          id: recordId,
          type: 'thin',
          moment: 'other',
          shape: 'arch',
          size: 'narrow',
          source: 'Thin notes',
          tag: 'Thin notes · wants more',
          title: getPlain(found.data.basename),
          sub: "It's short so far. Add what you know while it's fresh?",
          actions: [{ id: 'open', label: 'Add to it', style: 'paper', path: found.subject }],
          paths: [found.subject]
        }
      ];
    }
    return [];
  },
  words(findings, okFor) {
    const seen = new Set();
    const cards = [];
    for (const found of findings.filter((each) => each.kind === 'word')) {
      if (cards.length >= loomWorkFeedNotes.wordLimit) break;
      const key = found.data.word.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const recordId = 'word:' + found.subject;
      if (!okFor(recordId)) continue;
      cards.push({
        id: recordId,
        type: 'word',
        kind: 'word',
        moment: 'other',
        shape: 'plain',
        size: 'wide',
        source: 'Words',
        tag: 'Word · ' + found.data.kind,
        word: found.data.word,
        text: getClip(found.data.mean, loomWorkFeedNotes.wordChars),
        actions: [{ id: 'open', label: 'Open note', style: 'line', path: found.subject }],
        paths: [found.subject]
      });
    }
    return cards;
  }
};

if (typeof module !== 'undefined') module.exports = { loomWorkFeedNotes };
