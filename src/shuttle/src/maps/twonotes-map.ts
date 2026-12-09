// caps: none
// Shuttle (view-model) mapper `work-twonotes` (channel feed; kind duplicate): the "One note or two?" card of the Work
// Home feed (it takes the Contradictions slot when no two notes disagree). The first pair found wins. It names both
// notes, offers to open either one and to say "Separate" (the card goes away for good, action `never`). Merge
// (the second note's words at the bottom of the first, the second to the trash) is offered only where the host says
// it can: ctx.host.canMerge, which the Personal build's wiring passes in. Work Home creates and removes no notes, so it
// passes nothing and its card has no Merge; "Separate" is then its one solid button. No finding, no card.
// kit requires (dev/tools/to-modules.js)
const { getClip } = require('../../../bolts/src/zones/zones.js');
const { getPairTitles } = require('../../../bolts/src/text/note-names.ts');
const { loomWorkAway } = require('./away-map.ts');
const loomMapWorkTwonotes = {
  id: 'work-twonotes',
  caps: [],
  host: 'work',
  channel: 'feed',
  kinds: ['duplicate'],
  labelChars: 18,
  present(findings, ctx) {
    const canMerge = !!(ctx.host && ctx.host.canMerge);
    const okFor = loomWorkAway.okFor(ctx.decisions.all(), ctx.now);
    for (const found of findings) {
      const recordId = 'twonotes:' + found.subject;
      if (!okFor(recordId)) continue;
      const { first, second } = found.data;
      const [firstName, secondName] = getPairTitles(first, second);
      // (the two titles can start alike, so each button says where its note lives)
      const open = (side) =>
        getClip('Open from ' + (side.path.split('/')[0] || side.title), loomMapWorkTwonotes.labelChars);
      return [
        {
          id: recordId,
          key: recordId,
          type: 'twonotes',
          moment: 'other',
          shape: 'plain',
          size: 'wide',
          source: 'Note pipeline',
          tag: 'Pipeline · one note or two?',
          title: 'One Note or Two?',
          sub: `${firstName} and ${secondName} read alike.`,
          // (the two notes as rows with their whole titles: the phone draws them as two tappable rows)
          rows: [first, second].map((side, index) => ({
            kind: '',
            names: [index ? secondName : firstName],
            paths: [side.path]
          })),
          // (one solid button: Merge where the host can merge, else Separate; the rest are outline buttons, so
          // the open buttons end up in the more list. Separate is the old Never action.)
          actions: [
            ...(canMerge ? [{ id: 'merge', label: 'Merge', style: 'solid' }] : []),
            { id: 'never', label: 'Separate', style: canMerge ? 'line' : 'solid' },
            { id: 'open', label: open(first), style: 'line', path: first.path },
            { id: 'open-other', label: open(second), style: 'line', path: second.path }
          ],
          paths: [first.path, second.path],
          findings: [found.id],
          stamp: ctx.now
        }
      ];
    }
    return [];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapWorkTwonotes };
