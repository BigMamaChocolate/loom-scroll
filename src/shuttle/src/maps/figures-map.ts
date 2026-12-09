// caps: none
// Shuttle (view-model) mapper `work-figures` (channel feed; kind figure): the existing "Thin note, wants more" card,
// worded as the note wanting a source. It names the note's own figure (a long quote does not fit the thin slot). One
// card, the newest note's first figure; no finding, no card. There is no new card type: the card is `thin`,
// arch-shaped, as feed-notes' plain thin card.
// kit requires (dev/tools/to-modules.js)
const { loomWorkAway } = require('./away-map.ts');
const loomMapWorkFigures = {
  id: 'work-figures',
  caps: [],
  host: 'work',
  channel: 'feed',
  kinds: ['figure'],
  present(findings, ctx) {
    const okFor = loomWorkAway.okFor(ctx.decisions.all(), ctx.now);
    for (const found of findings) {
      const recordId = 'figure:' + found.subject;
      if (!okFor(recordId)) continue;
      return [
        {
          id: recordId,
          key: recordId,
          type: 'thin',
          moment: 'other',
          shape: 'arch',
          size: 'narrow',
          source: 'Thin notes',
          tag: 'Thin notes · wants a source',
          title: found.data.basename,
          sub: `It says ${found.data.figure} but not from where. Add the source?`,
          actions: [{ id: 'open', label: 'Add a source', style: 'paper', path: found.data.note }],
          paths: [found.data.note],
          findings: [found.id],
          stamp: ctx.now
        }
      ];
    }
    return [];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapWorkFigures };
