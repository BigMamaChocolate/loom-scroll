// caps: none
// Tapestry (view): desktop Home, the pinned find / ask / park pill: its numbers, when it shows and its entrance.
// Pure; the DOM work is home-pinned-bar.ts (the switch) and home-pinned-flight.ts (the hand-off with the hero's
// field); the entrance itself is css. Not scroll-linked: the pill catches when the hero field's top reaches the
// pill's seat, one class switch. The look is the phone's caught pill (home-hero-phone.css): 48 px tall, 24 px
// corners, 10 px above and 8 px below on a ground strip.

const PINNED_BAR = {
  barH: 48, // the rust pill
  radius: 24,
  padTop: 10, // ground colour above the pill (the strip): also the pill's seat, from the top of the scroll area
  padBottom: 8, // ... and below it
  stripH: 66, // the strip that holds it: cards slide under it; a row label stops below it
  catchBand: 8 // px the field must come back down past the seat before the pill lets go (no flicker at the line)
};

// How long the hero's own collapse (home-hero.css: 1.2 s, the panel's contents 0.25 s later) moves the field. The catch
// waits this long after a change of state, then reads the field again.
const HERO_MOVE_MS = 1500;

// The pill's entrance, written into the css as `tp-pin-enter` (the test keeps the two in step): a short slide
// down from risePx above its seat with a soft fade and a barely visible overshoot, transform and opacity only.
// Leaving is instant.
const PINNED_ENTER = {
  ms: 360,
  ease: 'cubic-bezier(0.22, 1.2, 0.36, 1)', // (settles into the seat with about a pixel of overshoot)
  risePx: 14
};

/** @param state fieldTop (the hero field's top, px below the top of the scroll area), isHolding
 * @returns {boolean} true when the field has reached the pill's seat (and, once caught, until it is back down past
 * the band) */
function getIsFieldCaught(state: { fieldTop: number; isHolding: boolean }): boolean {
  const limit = PINNED_BAR.padTop + (state.isHolding ? PINNED_BAR.catchBand : 0);
  return state.isHolding ? state.fieldTop < limit : state.fieldTop <= limit;
}

/** @param state isPhone (the phone has its own pill), isFirst (the landing), isFieldCaught (getIsFieldCaught),
 * isHeroMoving (the collapse is running: the field's rectangle is moving, so the state waits), isHolding
 * @returns {boolean} true when the pinned bar shows */
function getIsBarPinned(state: {
  isPhone: boolean;
  isFirst: boolean;
  isFieldCaught: boolean;
  isHeroMoving: boolean;
  isHolding: boolean;
}): boolean {
  if (state.isPhone || state.isFirst) return false;
  if (state.isHeroMoving) return state.isHolding;
  return state.isFieldCaught;
}

if (typeof module !== 'undefined')
  module.exports = {
    PINNED_BAR,
    PINNED_ENTER,
    HERO_MOVE_MS,
    getIsFieldCaught,
    getIsBarPinned
  };
