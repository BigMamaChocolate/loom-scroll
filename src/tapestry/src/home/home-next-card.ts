// caps: none
// Tapestry (view): Home: the next card of a one-at-a-time slot (the Next task card) shows at once when the user has
// just dealt with the one before: Done, Not now, or the undo of either. Home holds every other new card in the "new
// cards are waiting at the top" line until the page is back at the top; the next task is the card the user is asking
// for, so it takes the old one's place now (a screenshot choice does the same: home-shot-card.ts), and nothing else
// moves.
// showNextCard(card): the jobs rerun first (plugin.home.settle), then the cards of card.type in the feed are swapped
// for the fresh feed's. The methods are mixed into the Home view with the other home-* classes.
// Tested in Node: tapestry/test/home/home-next-card.test.js.
import type { HomeCardPartState } from './home-view-state';
const { getFeedWithNext } = require('../../../shuttle/src/home/feed-next.ts');

interface WorkHomeNextCard extends HomeCardPartState {}
class WorkHomeNextCard {
  async showNextCard(card) {
    if (this.rest === null) return; // (the view closed: nothing is drawn)
    const home = this.plugin.home;
    if (home && home.settle) await home.settle();
    const fresh = this.plugin.getHomeNow();
    const swapCards = (feed) => getFeedWithNext(feed, fresh.feed, card.type);
    this.data = Object.assign({}, this.data, { feed: swapCards(this.data.feed) });
    // (the cards waiting at the top join from `pending` later: it must not bring the old task back)
    if (this.pending) this.pending = Object.assign({}, this.pending, { feed: swapCards(this.pending.feed) });
    this.waiting = (this.waiting || []).filter((waitingItem) => waitingItem.type !== card.type);
    this.drawFeed();
    this.drawWaiting();
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeNextCard };
