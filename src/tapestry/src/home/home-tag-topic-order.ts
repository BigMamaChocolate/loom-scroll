// caps: none
// Tapestry (view): Home, the phone's topic filter: which topics the list shows, and in what order. Topics go by how
// many feed cards they have (most first, ties by name). The list shows the first six; with more there is a last row,
// "See all" (never a number), which opens every topic in the same list. The picked topic is always visible, even when
// it is not among the first six.
//   getTopicOrder(counts, { current, isAll }) -> { topics, hasMore }
//   counts: { tag key: number of cards }; current: the picked key ('' = none); isAll: "See all" was tapped
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tag-topic-order.test.js.

/** How many topics the short list shows before "See all". */
const SHORT_LIST = 6;

/** The topics to draw (keys, in order) and whether a "See all" row follows them. */
function getTopicOrder(
  counts: Record<string, number>,
  options: { current: string; isAll: boolean }
): { topics: string[]; hasMore: boolean } {
  const { current, isAll } = options;
  const all = Object.keys(counts).sort((first, second) => counts[second] - counts[first] || (first < second ? -1 : 1));
  if (current && !all.includes(current)) all.push(current);
  if (isAll || all.length <= SHORT_LIST) return { topics: all, hasMore: false };
  const first = all.slice(0, SHORT_LIST);
  const topics = current && !first.includes(current) ? [...first, current] : first;
  return { topics, hasMore: true };
}

if (typeof module !== 'undefined') module.exports = { getTopicOrder, SHORT_LIST };
