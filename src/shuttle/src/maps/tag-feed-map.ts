// caps: none
// Shuttle (view-model) mapper `tag-feed` (channel feed; kind tagged): the Off Home's two tag-fed cards, the ones a
// model fills on Local: Best guess (#decision) and Contradictions (#conflict). One card per tag card from the
// findings of the job `tag-notes` (maps/tag-card-shapes.ts). A card whose tag no note carries is not made: its
// slot stays and shows "Add #tag to a note to fill this.". Every other card is filled by its rule job, as on Local.
const { getFeedCards } = require('./tag-card-shapes.ts');

const loomMapTagFeed = {
  id: 'tag-feed',
  caps: [],
  host: 'personal',
  channel: 'feed',
  kinds: ['tagged'],
  present(findings, ctx) {
    return getFeedCards(
      findings.filter((found) => found.kind === 'tagged'),
      ctx.now
    );
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapTagFeed };
