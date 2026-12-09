// caps: none
// Tapestry (pure): the card Home's page is scrolled to. A pixel scrollTop is wrong once pictures and clips above it get
// their final heights, so Back remembers the top visible card and how far its top sits from the page's top, and puts
// that card back there. Tested in Node: tapestry/test/home/home-keep-scroll.test.js.

type Rect = { top: number; bottom: number };
type Boxed = { getBoundingClientRect(): Rect };
/** The top visible card (by id) and its top's distance below the page's top (negative: partly above). */
type FeedAnchor = { id: string; offset: number };

/** The first card in the page that reaches below the page's top edge, or undefined (no cards awake in the map). */
function getFeedAnchor(page: Boxed, cards: Map<string, Boxed> | undefined): FeedAnchor | undefined {
  if (!cards) return undefined;
  const edge = page.getBoundingClientRect().top;
  let best: { cardId: string; rect: Rect } | undefined;
  for (const [cardId, element] of cards) {
    const rect = element.getBoundingClientRect();
    if (rect.bottom - rect.top <= 0 || rect.bottom <= edge + 1) continue;
    if (!best || rect.top < best.rect.top) best = { cardId, rect };
  }
  return best ? { id: best.cardId, offset: Math.round(best.rect.top - edge) } : undefined;
}

/** Px to scroll (+ down) to put the anchor card back at its offset; undefined when it is not on the page. */
function getAnchorShift(page: Boxed, cards: Map<string, Boxed> | undefined, anchor: FeedAnchor): number | undefined {
  const element = cards && cards.get(anchor.id);
  if (!element) return undefined;
  return element.getBoundingClientRect().top - page.getBoundingClientRect().top - anchor.offset;
}

if (typeof module !== 'undefined') module.exports = { getFeedAnchor, getAnchorShift };
