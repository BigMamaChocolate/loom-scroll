// caps: none
// Tapestry (view): desktop Home, the pinned pill's hand-off with the hero's field. When the pinned state switches on
// (the hero field's top has reached the pill's seat), the hero's own field is hidden and the ground strip comes on at
// once; the pill's soft entrance is plain CSS (home-pinned-bar.css, tp-pin-enter: a short slide down with a fade).
// When it switches off, the pill hides at once and the hero field shows again and takes the field over. The two fields
// never show together. One class switch each way, never tied to the scroll position. The class state lives on the
// bar: `is-pinned` (shown), `is-seated` (the ground strip is on); the hero field wears `is-lifted` while the pill
// stands in for it. Tested in Node: tapestry/test/home/home-pinned-flight.test.js.
import type { HomePinPartState } from './home-view-state';
const { isReducedMotion } = require('./home-constants.ts');

interface HomePinnedFlight extends HomePinPartState {}
class HomePinnedFlight {
  isPinStill() {
    return isReducedMotion() || !!(this.root && this.root.hasClass && this.root.hasClass('wh-l2-still'));
  }

  // Called by the switch (home-pinned-bar.ts) after the class change: `isPinned` is the new state.
  pinFly(isPinned: boolean) {
    const stripBar = this.pinBar;
    if (!stripBar || !this.pinPill) return;
    if (isPinned) this.pinHeroField?.addClass('is-lifted'); // (the hero's own field hides at once: its space stays)
    stripBar.removeClass('is-leaving');
    stripBar.toggleClass('is-seated', isPinned);
    if (!isPinned) this.pinLand();
  }

  // The pill is gone: the hero's field shows again and takes the text, the results and the focus.
  pinLand() {
    this.pinHeroField?.removeClass('is-lifted');
    this.useBox('hero');
  }
}

if (typeof module !== 'undefined') module.exports = { HomePinnedFlight };
