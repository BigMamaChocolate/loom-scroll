// caps: none
// Tapestry (view): Work Home: the life feed. Look 2 is the only look, so this plans the cards and pictures and hands
// the plan to the Look 2 rows (home-look-rows.ts).
import type { HomeFreedPartState } from './home-view-state';
const { getWhPlanImages } = require('../art/images.ts');
const { WH_FEED_TYPES } = require('../../../shuttle/src/look/look.ts');
const { applyHomeFeed, getHomeOrderFeed } = require('../../../shuttle/src/home/feed-order.ts');
const { markRowHeadings } = require('./home-row-heading.ts');
const { isKnownFailedPicture } = require('./home-media-card.ts');
const { watchTodayRows } = require('./home-today-rows-near.ts');

// the short name of each feed card type
function getWkFeedNames() {
  const names = {};
  for (const whFeedTypesitem of WH_FEED_TYPES) names[whFeedTypesitem.id] = whFeedTypesitem.short;
  return names;
}

interface WorkHomeFeed extends HomeFreedPartState {}
class WorkHomeFeed {
  // ---------- the life feed: the Look 2 rows, moment order, a real end ----------
  drawFeed() {
    const element = this.feedEl;
    if (!element) return; // (the view closed and its feed is parked: home-keep-feed.ts)
    if (this.phoneDrawHeld?.()) return void (this.phoneDrawLate = true); // (a card is folding shut: home-card-close.ts)
    const scrollTop = this.contentEl.scrollTop; // (emptying the feed drops the page height and with it the scroll)
    this.drawScrollTop = scrollTop; // (the tides draw their rows around this place: home-tides.ts tideViewTop)
    if (this.holdHero) this.holdHero();
    element.empty();
    this.zonesEl = this.shelfEl = null;
    const art = this.plugin.settings.art || {},
      names = getWkFeedNames();
    const plan = this.planFeedImages(art, names);
    element.removeClass('wh-l2-feed');
    this.markLook();
    this.drawLookFeed(plan);
    watchTodayRows(this); // (today's rows move only near the viewport: home-today-rows-near.ts)
    markRowHeadings(this.contentEl); // (the row names, the hero's too, are level-2 headings for a screen reader)
    this.useStampTitles?.(element); // (a timestamp file name gives way to the first line: home-stamp-title.ts)
    if (this.drawUndo) this.drawUndo(); // (the one Undo for the last put-away sits at the top)
    if (this.contentEl.scrollTop !== scrollTop) this.contentEl.scrollTop = scrollTop; // a redraw never moves the page
  }

  // The Art folder without the hero window's picture, so it does not repeat in a card.
  getCardArt() {
    const settings = this.plugin.settings,
      windowPath = this.getWindowSettings ? this.getWindowSettings(settings).ownImage : '';
    return this.plugin.artImages().filter((item) => item.path !== windowPath);
  }

  // settings > Your feed: hidden types are left out, their order and colours apply; otherwise moment order. Pictures:
  // a picture card after each card that has an image, a card with only a title shown as its image, and what is left
  // for empty slots
  planFeedImages(art, names) {
    const cards = applyHomeFeed(
      (this.data.feed || []).filter(
        (feedItem) => !this.hidden.has(feedItem.id) && !isKnownFailedPicture(this.plugin, feedItem)
      ),
      this.plugin.settings.feed,
      getHomeOrderFeed
    );
    const plan = getWhPlanImages(cards, {
      art: this.getCardArt(),
      // (Look 2: a card with only a title keeps its slot and its words, as on the board; the art goes to the picture
      // parts and to the cards that sit on art, so the old "a picture instead of the card" conversion is off)
      fallback: false,
      off: art.off,
      names
    });
    this.planCards = plan.cards;
    this.fillPool = plan.pool;
    this.planById = new Map(plan.cards.map((card) => [card.id, card]));
    // (picture cards are not part of the fresh plan: the next drawFeed makes them again)
    this.shown = plan.cards.filter((card) => !card.extra);
    return plan;
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeFeed };
