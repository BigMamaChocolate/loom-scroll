// caps: none
// Shuttle (view-model): getFeedWithNext(feed, freshFeed, type) -> the feed with its cards of one type swapped for the
// fresh feed's cards of that type. Home uses it to put the next task where the one just dealt with was, without moving
// or adding anything else: other new cards keep waiting at the top of the page. Tested in Node:
// shuttle/test/home/feed-next.test.js.
type FeedCard = { id: string; type: string };

function getFeedWithNext(feed: FeedCard[] | undefined, freshFeed: FeedCard[] | undefined, type: string): FeedCard[] {
  const kept = (feed || []).filter((card) => card.type !== type);
  const next = (freshFeed || []).filter((card) => card.type === type);
  return [...kept, ...next];
}

if (typeof module !== 'undefined') module.exports = { getFeedWithNext };
