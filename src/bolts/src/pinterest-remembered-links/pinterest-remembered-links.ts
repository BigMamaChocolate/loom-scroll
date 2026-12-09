// caps: none
// Bolts (pure): the picture links Loom remembers for one board. New links go first, a link is kept once (same address
// = same picture), and over the cap the oldest go first.
// getRememberedLinks(remembered, fresh) -> the new list (the inputs are not changed)
// Tested in Node (test/pinterest-remembered-links/pinterest-remembered-links.test.js).
const LINK_CAP = 200;

function getRememberedLinks(remembered?: readonly string[], fresh?: readonly string[]): string[] {
  return [...new Set([...(fresh || []), ...(remembered || [])])].slice(0, LINK_CAP);
}

if (typeof module !== 'undefined') module.exports = { getRememberedLinks, LINK_CAP };
