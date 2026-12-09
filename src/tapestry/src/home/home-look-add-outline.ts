// caps: none
// Tapestry (view): the dotted outline of the "Add more projects" card, kept the shape of the card. The card's size and
// corners are set by the Home layout (the same call that shapes the project covers beside it), after the card is drawn
// and again whenever the row resizes; so the outline is read from the card itself, never typed in: each time the card's
// size changes the svg is drawn again from its width, height and computed corner radii (art/look-dot-outline.ts).
// Tested in Node: tapestry/test/home/home-look-add-outline.test.js.
const { drawDotOutline } = require('../art/look-dot-outline.ts');
const { drawSvgInto } = require('../art/svg-nodes.ts');

const CORNER_STYLES = [
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius'
];

/** Draws the outline into `holder` for the card's size and corners now; a card with no size yet draws nothing. */
function fitAddOutline(card: HTMLElement, holder: Element): void {
  const width = card.offsetWidth,
    height = card.offsetHeight;
  if (!width || !height) return;
  const style = getComputedStyle(card);
  const corners = CORNER_STYLES.map((name) => parseFloat(style[name as 'borderTopLeftRadius']) || 0);
  drawSvgInto(holder, drawDotOutline(width, height, corners as [number, number, number, number]));
}

/** Adds the outline holder to the card and keeps it drawn while the card is on the page (a page with no card sizes, as
 *  the test harness without layout, has none to draw). The observer lives as long as the card does. */
function watchAddOutline(card: any): void {
  if (typeof card.createDiv !== 'function') return;
  const holder = card.createDiv({ cls: 'wh-l2-dot-outline', attr: { 'aria-hidden': 'true' } });
  if (typeof ResizeObserver === 'undefined') return;
  new ResizeObserver(() => fitAddOutline(card, holder)).observe(card);
}

if (typeof module !== 'undefined') module.exports = { fitAddOutline, watchAddOutline };
