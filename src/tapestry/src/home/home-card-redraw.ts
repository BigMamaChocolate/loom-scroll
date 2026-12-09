// caps: none
// Tapestry (view): Home: a today card that changed (its note moved on, or its label changed) is drawn again in its own
// slot; the plan, the other slots and the tides stay as they are (scroll speed-up; this was a whole drawFeed).
// drawCardSlot(card) -> whether the card has a slot of today's rows; refreshCard puts the page right after one card
// (the phone layout fits that slot only), or asks for the full redraw when there is no slot to draw into.
// Tested in Node: test/home/home-card-redraw.test.js.

import type { HomeCardPartState } from './home-view-state';
const { markFoldedRows } = require('./home-fold-marks.ts');
interface HomeCardRedraw extends HomeCardPartState {}
/** The marks the drawers put on a slot (css reads them in place of :has): a slot drawn again starts without them. */
const SLOT_MARKS = [
  'wh-ph-has-media',
  'wh-ph-has-inset',
  'wh-ph-posted',
  'wh-has-todos',
  'wh-l2-life',
  'wh-l2-has-pic',
  'wh-ph-shows-pic',
  'wh-ph-has-textbox',
  'wh-ph-part-has-fold'
];

class HomeCardRedraw {
  // The card's slot emptied and drawn again with the card as it is now; its fit is forgotten so the next placing
  // measures it. False when no slot of today's rows holds the card.
  drawCardSlot(card): boolean {
    this.shown = (this.shown || []).map((shownItem) => (shownItem.id === card.id ? card : shownItem));
    const item = this.findCardSlot(card),
      was = this.lookCards && this.lookCards.get(card.id);
    if (!item || !was) return false;
    this.lookCards.set(card.id, { ...was, ...card });
    this.cardEls.delete(card.id);
    item.el.empty();
    item.el.removeClass('wh-l2-noart');
    for (const mark of SLOT_MARKS) item.el.removeClass(mark);
    item.fitKey = undefined;
    this.drawMediaOrSource(item.el, item.part);
    this.applyCardArt?.(item.el, item.part); // (its ⚙ and own picture: home-card-art.ts)
    markFoldedRows(item.el); // (the old list is gone: the parts around the slot are read again)
    for (const img of Array.from<HTMLImageElement>(item.el.querySelectorAll('.wh-pic-img')))
      this.watchLookArt?.(item.el, img);
    return true;
  }

  // Whether the card's drawn label is not the one the engine tick gives it now.
  isLabelStale(planCard): boolean {
    const element = this.cardEls.get(planCard.id);
    if (!element || !element.parentElement) return false;
    const lab = this.plugin.labelFor(planCard, this.planById.get(planCard.for)),
      sig = lab ? (lab.m || '') + '/' + (lab.w || '') : '';
    return (element.dataset.label || '') !== sig;
  }

  // The engine tick got a new label (plugin.labelTick): the cards it belongs to are redrawn in their own slots, with no
  // reorder and no re-fetch, and the page is placed once (the full redraw only for a card with no slot).
  relabel() {
    if (!this.rest || !this.planCards || !this.cardEls) return;
    const stale = this.planCards.filter((planCard) => this.isLabelStale(planCard)),
      isMissing = stale.map((planCard) => this.drawCardSlot(planCard)).includes(false);
    if (isMissing) this.queueLookRedraw();
    else if (stale.length) this.placeChanged(stale);
  }

  // One card redrawn in place and the page placed once; the full redraw only when the card has no slot.
  refreshCard(card) {
    if (this.drawCardSlot(card)) this.placeChanged([card]);
    else {
      this.shown = (this.shown || []).map((shownItem) => (shownItem.id === card.id ? card : shownItem));
      this.queueLookRedraw();
    }
  }

  // After cards were drawn again in their slots: the phone layout fits those slots only (home-look-phone-draw.ts); the
  // board places the page once (its slots are re-packed at the feed's width).
  placeChanged(cards) {
    if (this.layout !== 'phone' || !this.placePhoneOne) return this.placeLook();
    for (const card of cards) {
      const item = this.findCardSlot(card);
      if (item) this.placePhoneOne(item);
    }
    this.tidePlace?.(); // (the tides' between-rows pass, as placeLook ends: about 1 ms)
  }

  // The slot of today's rows that holds the card, or undefined.
  findCardSlot(card) {
    return (this.lookParts || []).find((each) => !each.isTide && each.part.source?.cardId === card.id);
  }
}

if (typeof module !== 'undefined') module.exports = { HomeCardRedraw };
