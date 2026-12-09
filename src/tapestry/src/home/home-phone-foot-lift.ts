// caps: none
// Tapestry (view): Home, the phone's button row near a big curve. The curve clearance (home-look-clear.ts) used to
// push a row in from the side, which put a card's "..." 25-30 px left of every other card's. On the phone the row
// never moves sideways: when it would have, it is lifted a step instead (margin below it), round after round, up to
// a cap, so the "..." of every card stays on one vertical line. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/home/home-phone-foot-lift.test.js.

/** One round's lift (px). */
const FOOT_LIFT_STEP = 20;
/** The most a row is lifted (px): three rounds. */
const FOOT_LIFT_MAX = 60;

/** The right inset (px) of a plain phone card's button row: every "..." ends this far from the card's right edge. */
const FOOT_INSET = 32;

/** @param padRight the card's right padding (px) @returns {number} the margin (0 or negative, px) that pulls the row
 * back out to the plain inset when the card's own padding is wider (room it keeps for a curve); the curve itself is
 * then answered by lifting the row, never by moving it sideways. */
function getPhoneFootPull(padRight: number): number {
  return Number.isFinite(padRight) && padRight > FOOT_INSET ? FOOT_INSET - padRight : 0;
}

/** @param current the lift the row has now (px) @param shift the sideways shift the clearance asked for
 * @returns {number} the lift the row has after this round */
function getPhoneFootLift(current: number, shift: { left: number; right: number }): number {
  if (!shift.left && !shift.right) return current;
  return Math.min(FOOT_LIFT_MAX, current + FOOT_LIFT_STEP);
}

if (typeof module !== 'undefined')
  module.exports = { getPhoneFootLift, getPhoneFootPull, FOOT_LIFT_STEP, FOOT_LIFT_MAX, FOOT_INSET };
