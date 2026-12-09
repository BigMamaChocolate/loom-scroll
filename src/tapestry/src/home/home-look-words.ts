// caps: none
// Tapestry (view): Work Home, Look 2: the fixed word of a word card is set so it fits its lane, the card's width
// between its padding (the circle's bite is on the other side of that padding): it shrinks, never breaks and never
// runs under a curve. Needs a laid-out page (it measures); the sizes are art/look-trim.ts getFitSize (tested in Node).
const { getFitSize } = require('../art/look-trim.ts');

/** The smallest size (px) a fixed word is shrunk to (a word is never broken or cut). */
const WORD_MIN_PX = 15;

/** The width of the card's text lane: the card less its left and right padding (0 when the page is not laid out). */
function getLane(card: HTMLElement): number {
  const style = getComputedStyle(card);
  return card.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
}

/** Set every fixed word of the cards in `parts` (each has an `el`) to the size that fits its card's lane. */
function fitLookWords(parts: Array<{ el: HTMLElement }>): void {
  for (const item of parts) {
    for (const word of Array.from<HTMLElement>(item.el.querySelectorAll('.wh-word-t'))) {
      word.style.fontSize = '';
      const card = word.closest<HTMLElement>('.wh-l2-card'),
        lane = card ? getLane(card) : 0;
      if (lane <= 0) continue;
      const size = parseFloat(getComputedStyle(word).fontSize) || WORD_MIN_PX;
      const fitted = getFitSize(size, WORD_MIN_PX, (candidate) => {
        word.style.fontSize = candidate + 'px';
        return word.scrollWidth <= lane + 1; // (a block: its box is the lane or 0; only scrollWidth is the text)
      });
      word.style.fontSize = fitted + 'px';
    }
  }
}

if (typeof module !== 'undefined') module.exports = { WORD_MIN_PX, fitLookWords };
