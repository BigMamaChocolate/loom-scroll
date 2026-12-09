// caps: none
/* eslint-disable local/function-verb-name --
   every method of this mixin starts with `phone`, so no name collides with another slice of the Home view. */
// Tapestry (view): Home, cards that go away together fold away together. When the feed channel says several cards are
// gone (a tag was muted or limited in Settings, a note changed), the ones on the screen fold shut at the same time
// (the fold of a closing card, home-card-close.ts), then the feed is redrawn without them and the cards below slide up
// (home-card-flip.ts). Cards off the screen simply go. Without the phone's small motions (not a phone, reduced motion)
// every card is gone at once, as before. phoneFoldTogether(ids) is called by onFeedChange (home-draw.ts).
// Tested in Node: tapestry/test/home/home-cards-fold.test.js.

const FOLD_KIND = { kind: 'fold', lead: '' };

class HomeCardsFold {
  [member: string]: any;

  // Whether the card's article is on the screen (a rect that reaches the visible part of the window).
  phoneIsOnScreen(article: any): boolean {
    const rect = article && article.getBoundingClientRect ? article.getBoundingClientRect() : null;
    const screenHeight = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : Infinity;
    return !!rect && rect.bottom >= 0 && rect.top <= screenHeight;
  }

  // Folds the cards (ids) that are on the screen together, then lets them go. Returns the promise of the last step
  // (or undefined when they went at once).
  phoneFoldTogether(ids: string[]): Promise<void> | void {
    const goAll = () => {
      for (const identifier of ids) this.foldCard(identifier);
    };
    const closings: any[] = [];
    if (this.phoneMotion && this.phoneMotion()) {
      for (const identifier of ids) {
        const article = this.cardEls && this.cardEls.get(identifier);
        const part = article && article.closest ? article.closest('.wh-l2-part') : null;
        const closing = part && this.phoneIsOnScreen(article) ? this.phoneCloseRun(part, article, FOLD_KIND) : null;
        if (closing) closings.push(closing);
      }
    }
    if (!closings.length) return goAll();
    return Promise.all(closings.map((closing) => closing.done)).then(() => this.phoneFlipAround(goAll));
  }
}

if (typeof module !== 'undefined') module.exports = { HomeCardsFold };
