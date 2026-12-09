// caps: none
// Tapestry (view): Home, the drawn arrow of the back-to-top button, desktop and phone alike. An up arrow with a stem
// (a vertical line and a two-stroke head), hairline like Home's line art: 1.5 px, round caps and joins, no fill, 20 px,
// centred in its button. It strokes with the button's own colour (`currentColor`), which the button css sets to the
// brand ochre, so nothing here names a colour. Tested in Node: tapestry/test/home/home-top-arrow-icon.test.js.

const ARROW_SIZE = 20;
const ARROW_VIEW = '0 0 24 24';
const ARROW_STROKE = '1.5';
// the stem from (12, 21) up to (12, 3), then the head: (5, 10) to the tip and down to (19, 10); centred on 12, 12
const ARROW_PATH = 'M12 21V3M5 10l7-7 7 7';

/** Draws the arrow into `button` (an element with `createSvg`) and returns the svg. */
function drawTopArrow(button: any): any {
  const svg = button.createSvg('svg', {
    cls: 'wh-top-arrow',
    attr: {
      viewBox: ARROW_VIEW,
      width: String(ARROW_SIZE),
      height: String(ARROW_SIZE),
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': ARROW_STROKE,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      focusable: 'false'
    }
  });
  svg.createSvg('path', { attr: { d: ARROW_PATH } });
  return svg;
}

if (typeof module !== 'undefined') module.exports = { drawTopArrow, ARROW_SIZE, ARROW_PATH };
