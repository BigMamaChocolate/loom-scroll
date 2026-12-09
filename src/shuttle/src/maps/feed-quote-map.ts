// caps: none
// kit requires (dev/tools/to-modules.js)
const { getIsoDate, getHash } = require('../../../bolts/src/zones/zones.js');
// Shuttle (view-model) helper: the quote card of the Work Home feed (zones.js 304-317). One quote a day, the same all
// day, from the quote
// findings that are not put away. The pick uses getHash(today), NOT loomHash, so the card stays the one zones.js
// picked.
//   card(findings, okFor, now) -> the card or null.
const loomWorkFeedQuote = {
  card(findings, okFor, now) {
    const live = findings
      .filter((found) => found.kind === 'quote' && okFor('quote:' + found.subject))
      .sort((left, right) => (left.subject < right.subject ? -1 : left.subject > right.subject ? 1 : 0));
    if (!live.length) return null;
    const found = live[getHash(getIsoDate(now)) % live.length];
    const author = found.data.author;
    const path = found.sources[0].path;
    return {
      id: 'quote:' + found.subject,
      type: 'quote',
      moment: 'other',
      shape: 'plain',
      size: 'wide',
      source: 'Quotes',
      tag: 'Quote',
      quote: found.data.text,
      by: author,
      from: (author ? author + ' · ' : '') + 'from your notes',
      actions: [{ id: 'open', label: 'Open note', style: 'line', path }],
      paths: [path]
    };
  }
};

if (typeof module !== 'undefined') module.exports = { loomWorkFeedQuote };
