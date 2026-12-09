// caps: none
// Tapestry (view): Home, the drawn three dots of every round "..." (overflow) button, desktop and phone alike. One svg,
// 16 px, three filled dots on one line, in the button's own colour (`currentColor`), hidden from screen readers: the
// button carries its own accessible name. Tested in Node: tapestry/test/home/home-overflow-dots-icon.test.js.

const DOTS_SIZE = 16;
const DOTS_VIEW = '0 0 16 16';
const DOTS_RADIUS = '1.5';
const DOTS_CENTRE_Y = '8';
const DOTS_CENTRES_X = ['2.5', '8', '13.5'];
/** The name a round "..." button gives to screen readers. */
const OVERFLOW_LABEL = 'More';

/** Draws the three dots into `button` (an element with `createSvg`) and returns the svg. */
function drawOverflowDots(button: any): any {
  const svg = button.createSvg('svg', {
    cls: 'wh-overflow-dots',
    attr: {
      viewBox: DOTS_VIEW,
      width: String(DOTS_SIZE),
      height: String(DOTS_SIZE),
      fill: 'currentColor',
      'aria-hidden': 'true',
      focusable: 'false'
    }
  });
  for (const centreX of DOTS_CENTRES_X) {
    svg.createSvg('circle', { attr: { cx: centreX, cy: DOTS_CENTRE_Y, r: DOTS_RADIUS } });
  }
  return svg;
}

if (typeof module !== 'undefined') module.exports = { drawOverflowDots, DOTS_SIZE, OVERFLOW_LABEL };
