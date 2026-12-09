// caps: none
// Shuttle: Work Home's card stamps (V1b). Mappers stamp every card with the time they ran, so without this every card
// would look changed on every
// refresh. whCardStamps() -> { keep(cards) -> cards }: a card keeps the stamp it had while the rest of the card (JSON
// without `stamp`) is unchanged.
// Pure; tested in Node (test/card-stamps.test.js). It remembers every card it has seen (ids are few), so a card that
// leaves and returns keeps its stamp too.
/**
 * @returns {{ keep(cards: any[]): any[] }}
 */
function getWhCardStamps() {
  /** @type {Map<string, { signature: string, stamp: number }>} */
  const seen = new Map();
  // recapState is the recap's own bookkeeping (its look mark is "now" until "Got it" is pressed), not something the
  // card shows
  const getSignatureOf = (card) => JSON.stringify(Object.assign({}, card, { stamp: 0, recapState: null }));

  function keepOne(card) {
    const signature = getSignatureOf(card);
    const before = seen.get(card.id);
    if (before && before.signature === signature) return Object.assign({}, card, { stamp: before.stamp });
    seen.set(card.id, { signature, stamp: card.stamp });
    return Object.assign({}, card);
  }

  return { keep: (cards) => cards.map(keepOne) };
}

if (typeof module !== 'undefined') module.exports = { getWhCardStamps };
