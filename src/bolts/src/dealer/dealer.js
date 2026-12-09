// caps: hub-read
// Bolts (model) job `dealer` (kind dealer; subject: the card id): Dealer's open cards in the order the deck offers them
// (cap 30).
// Reads only through ctx.hub.cards() (records addressed to this vault); it never creates or changes a card. A card is
// not a vault note,
// so a finding has no source and is never stale. data: cardId, title, step, small, energy, estimate, state, updated
// (never the raw record).
// kit requires (dev/tools/to-modules.js)
// @ts-check
const FORMAT_KEY = 'v';
/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobDealer = {
  id: 'dealer',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['dealer'],
  wakes: ['hub-record'],
  cap: 30,
  caps: ['hub-read'],
  reads: () => false,
  async run(ctx) {
    let offered = null;
    try {
      offered = ctx.hub && ctx.hub.cards ? ctx.hub.cards() : null;
    } catch (error) {
      ctx.say('job dealer: the cards could not be read: ' + (error && error.message));
    }
    if (!Array.isArray(offered)) return [];
    return offered
      .filter((card) => card && card.id)
      .map((card) => ({
        [FORMAT_KEY]: 1,
        id: 'dealer:' + card.id,
        job: 'dealer',
        kind: 'dealer',
        subject: String(card.id),
        made: ctx.now,
        by: 'rules',
        sources: [],
        quotes: [],
        data: {
          cardId: String(card.id),
          title: card.title || '',
          step: card.step || '',
          small: card.small || '',
          energy: card.energy || '',
          estimate: card.estimate || 0,
          state: card.state || 'open',
          updated: card.updated || ''
        },
        guess: false,
        fresh: 'live'
      }));
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobDealer };
