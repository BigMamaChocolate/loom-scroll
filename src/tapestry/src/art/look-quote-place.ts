// caps: none
// Tapestry (art): Look 2, where the caption of a picture (its quote and its credit line) sits in a card whose
// bottom-left corner has a big curve. Law: words start on the card's one left margin (32 px) and keep CURVE px from
// every curve. A caption that sits on the foot's plain 28 px had to be pushed in by the curve (66 px in on a wide card,
// and its credit line further than its quote), so the caption is lifted off the foot instead, as far as the curve
// needs, and only when even the highest foot (FOOT_MAX) still meets the curve is it moved in. Pure: no DOM.
// getQuotePlace(radius) -> { left, foot }: the caption's left padding and its padding above the card's foot, in px.
// Tested in Node: tapestry/test/art/look-quote-place.test.js.

/** The card's inner margin: where words start on a straight side (numbers.md). */
const MARGIN = 32;
/** The caption's plain distance from the card's foot (the bottom padding the css gives it). */
const FOOT = 28;
/** The highest the caption may be lifted off the foot for a curve, px. */
const FOOT_MAX = 64;
/** How far words keep from a curve, px (art/look-clear.ts CURVE_MARGIN). */
const CURVE = 16;

type Place = { left: number; foot: number };

/** @returns the px a caption's bottom-left corner must start in so it keeps CURVE from a corner of `radius`, for a
 *  caption whose last line ends `foot` above the card's foot */
function getCurveLeft(radius: number, foot: number): number {
  const rise = foot - CURVE,
    below = radius - rise;
  if (radius <= 0 || below <= 0) return CURVE;
  const across = radius - Math.sqrt(radius * radius - below * below);
  return Math.ceil(across) + CURVE;
}

/** @param radius the card's bottom-left corner radius, px (0 for none)
 *  @returns the lowest foot (never below FOOT) that lets the caption start on the card's margin; when none up to
 *  FOOT_MAX does, FOOT_MAX with the left moved in as far as the curve needs */
function getQuotePlace(radius: number): Place {
  for (let foot = FOOT; foot <= FOOT_MAX; foot++) {
    const left = Math.max(MARGIN, getCurveLeft(radius, foot));
    if (left === MARGIN) return { left, foot };
  }
  return { left: Math.max(MARGIN, getCurveLeft(radius, FOOT_MAX)), foot: FOOT_MAX };
}

if (typeof module !== 'undefined') module.exports = { getQuotePlace };
