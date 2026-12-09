// caps: none
// Tapestry (view): Home, the tides under the phone's topic filter: what home-tides.ts asks about the picked topic.
// The Home view says its topic (`view.tagTopicNow()`, '' = Everything or no filter on this device), its channel list
// (`view.tideList`) and the host's tide count (`view.tideAskedCount()`); with no topic every answer is the old one.
//   getTopicFeed(view) -> { cards, isExhausted }: the channel's cards narrowed to the topic (home-tag-filter-cards.ts)
//   canTopicGo(view) -> whether the scroll may ask the host for one more tide
//   getTopicAsked(view, count) -> the `asked` the rows and the end card are planned with
// Tested in Node: tapestry/test/home/home-tides-topic.test.js.
const { getTagAsked, getTagFeed } = require('./home-tag-filter-cards.ts');
const { getTideEnd } = require('./home-tides-rows.ts');

type TopicView = {
  tagTopicNow?: () => string;
  tideList?: any[];
  tideAskedCount: () => number;
};

/** The channel's cards narrowed to the view's topic, and whether the topic has no more notes to load. */
function getTopicFeed(view: TopicView): { cards: any[]; isExhausted: boolean } {
  const topic = view.tagTopicNow ? view.tagTopicNow() : '';
  return getTagFeed(view.tideList || [], { topic, asked: view.tideAskedCount() });
}

/** Whether one more tide can be asked for: Everything as before; under a topic, until every note had its turn. */
function canTopicGo(view: TopicView & { tideCards: () => any[] }): boolean {
  if (view.tagTopicNow && view.tagTopicNow()) return !getTopicFeed(view).isExhausted;
  return getTideEnd(view.tideCards().length, view.tideAskedCount()).canGo;
}

/** The asked count to plan `count` cards with: the host's, or under a topic what its cards fill. */
function getTopicAsked(view: TopicView, count: number): number {
  if (!view.tagTopicNow || !view.tagTopicNow()) return view.tideAskedCount();
  return getTagAsked(count, getTopicFeed(view).isExhausted);
}

if (typeof module !== 'undefined') module.exports = { getTopicFeed, canTopicGo, getTopicAsked };
