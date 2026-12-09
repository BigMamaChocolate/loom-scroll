// caps: none
// Shuttle (view-model): action `not-now` (the card button id `notnow`). Not now on a "Sort this note?" card or a "Next
// task" card (type handme) puts it away until tomorrow, with no penalty: it comes back; the Next task card also asks
// for the next task (`next`: Home shows it at once). On any other card ("Not this") it is not built yet. Registry:
// actions.ts. Tested in Node: shuttle/test/actions/actions.test.js and not-now.test.js.
const NEXT_CARD_TYPE = 'handme';
const PUT_AWAY_TYPES = ['sort', NEXT_CARD_TYPE];
const notNow = {
  id: 'not-now',
  closes: { kind: 'later', lead: '' },
  run: async (card: any, act: any): Promise<Record<string, any>> => {
    if (!PUT_AWAY_TYPES.includes(card.type)) return { soon: act.label || act.id };
    return card.type === NEXT_CARD_TYPE ? { away: 'later', next: true } : { away: 'later' };
  }
};

if (typeof module !== 'undefined') module.exports = { notNow };
