// caps: none
// Shuttle (view-model) mapper `work-contradictions` (channel feed; kind contradiction): the "Two notes disagree" card
// of the Work Home feed (plain, wide). Its question holds the thing and both values ("The Atlas launch date: 14
// November, or 2 December?"); the two quotes sit beside the note each came from; "Open both" opens the first note.
// The newest finding makes the card, at most MAX_CARDS of them. No finding, no card. No counts or "overdue".
// kit requires (dev/tools/to-modules.js)
const MAX_CARDS = 2;
const getNoteName = (path) => path.replace(/^.*\//, '').replace(/\.md$/, '');
const getCapital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const loomMapWorkContradictions = {
  id: 'work-contradictions',
  caps: [],
  host: 'work',
  channel: 'feed',
  kinds: ['contradiction'],
  present(findings, ctx) {
    const newest = findings.slice().sort((first, second) => second.made - first.made);
    return newest.slice(0, MAX_CARDS).map((found) => {
      const { thing: topic, a, b } = found.data;
      const recordId = 'contra:' + found.subject;
      return {
        id: recordId,
        key: recordId,
        type: 'contra',
        moment: 'other',
        shape: 'plain',
        size: 'wide',
        source: 'Contradictions',
        question: `${getCapital(topic)}: ${a.label}, or ${b.label}?`,
        from: 'Two notes disagree about ' + topic,
        quotes: [a, b].map((side) => ({ text: side.quote, where: getNoteName(side.path) })),
        actions: [{ id: 'open', label: 'Open both', style: 'solid', path: a.path }],
        paths: [a.path, b.path],
        findings: [found.id],
        stamp: ctx.now
      };
    });
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapWorkContradictions };
