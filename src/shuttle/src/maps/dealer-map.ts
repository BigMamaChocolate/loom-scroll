// caps: none
// Shuttle (view-model) mapper `work-dealer` (channel feed; kind dealer): the one Dealer card on the Work Home feed, the
// card the deck offers first
// (oldest-updated first), in the shape the host's own card had before Loom. It follows work-feed, so it comes last in
// the feed.
// kit requires (dev/tools/to-modules.js)
const loomMapWorkDealer = {
  id: 'work-dealer',
  caps: [],
  host: 'work',
  channel: 'feed',
  kinds: ['dealer'],
  present(findings, ctx) {
    const ordered = findings
      .slice()
      .sort((first, second) => String(first.data.updated || '').localeCompare(String(second.data.updated || '')));
    const found = ordered[0];
    if (!found) return [];
    const recordId = 'dealer:' + found.data.cardId;
    return [
      {
        id: recordId,
        type: 'dealer',
        moment: 'other',
        shape: 'plain',
        size: 'narrow',
        tone: 'teal',
        source: 'Cards',
        tag: 'One card',
        title: found.data.title,
        text: found.data.step || '',
        dealer: { id: found.data.cardId },
        actions: [
          { id: 'done', label: 'Done', style: 'solid' },
          { id: 'notnow', label: 'Not this', style: 'line' }
        ],
        paths: [],
        key: recordId,
        findings: [found.id],
        stamp: ctx.now
      }
    ];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapWorkDealer };
