// caps: none
// Tapestry (view): Home, the Recent card shows only as many note links as fit at their full 44 px tap height
// (numbers.md: every tap target 44 px tall). A link that does not fit is cut, last first, with the dot before it; the
// first link (the card's title) always stays. Redone on every placement: the cut marks are cleared first.
// fitRecentLinks(card, room) -> how many links are shown
// Tested in Node: tapestry/test/home/home-look-recent-fit.test.js.

const BOTTOM_ROOM = 8;
const CUT = 'wh-l2-cut';
/** The dot after link i is dots[i - 1], and the link being cut is index shown - 1: the one before it is shown - 3. */
const DOT_INDEX_SHIFT = 3;

/** @param card the Recent card element; room the px the last link keeps clear of the card's bottom
 *  @returns the number of links left showing */
function fitRecentLinks(card: HTMLElement, room: number = BOTTOM_ROOM): number {
  const links = Array.from<HTMLElement>(card.querySelectorAll('.wh-l2-link'));
  const dots = Array.from<HTMLElement>(card.querySelectorAll('.wh-l2-dot'));
  for (const element of [...links, ...dots]) element.classList.remove(CUT);
  const isOver = (link: HTMLElement): boolean =>
    link.getBoundingClientRect().bottom > card.getBoundingClientRect().bottom - room;
  let shown = links.length;
  while (shown > 1 && isOver(links[shown - 1])) {
    links[shown - 1].classList.add(CUT);
    // (the dot after the link before this one, which is now the last: the dot after link i is dots[i - 1])
    const dot = dots[shown - DOT_INDEX_SHIFT];
    if (dot) dot.classList.add(CUT);
    shown--;
  }
  return shown;
}

if (typeof module !== 'undefined') module.exports = { fitRecentLinks };
