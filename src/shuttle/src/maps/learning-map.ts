// caps: none
// Shuttle (view-model) mapper `work-learning` (channel feed; kind learning): the learning explainer card of the Work
// Home feed, drawn as the sample explainer was (leaf; the note's heading as the title, its first list lines as the
// list; "Open note" and "Explain a bit more" as the two buttons). The most recently changed learning note wins. No
// finding, no card. "Explain a bit more" carries its question ("Explain <title> a bit more."): the ask-now action puts
// it in Home's box and asks it.
// kit requires (dev/tools/to-modules.js)
const { getFromLine } = require('../../../bolts/src/text/note-names.ts');
const loomMapWorkLearning = {
  id: 'work-learning',
  caps: [],
  host: 'work',
  channel: 'feed',
  kinds: ['learning'],
  present(findings, ctx) {
    const [found] = findings.slice().sort((first, second) => second.data.mtime - first.data.mtime);
    if (!found) return [];
    const explainer = found.data;
    const recordId = 'learn:' + found.subject;
    return [
      {
        id: recordId,
        key: recordId,
        type: 'explain',
        moment: 'other',
        shape: 'leaf',
        size: 'wide',
        source: 'Learning',
        tag: 'Learning · explainer',
        from: getFromLine(explainer.basename, ctx.now ?? Date.now()),
        title: explainer.title,
        list: explainer.list.slice(),
        actions: [
          { id: 'open', label: 'Open note', style: 'solid', path: found.subject },
          {
            id: 'more',
            label: 'Explain a bit more',
            style: 'line',
            question: `Explain ${explainer.title} a bit more.`
          }
        ],
        paths: [found.subject],
        findings: [found.id],
        stamp: ctx.now
      }
    ];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapWorkLearning };
