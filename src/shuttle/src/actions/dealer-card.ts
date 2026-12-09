// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `dealer-card`: every button of the Dealer's one card goes to the Dealer
// (host.dealerAct(dealer, button id)); once it acted the card goes as done. (Named dealer-card: kit file names are
// unique and bolts has a dealer.js.) Registry: actions.ts. Tested in Node: shuttle/test/actions/actions.test.js.
const dealerCard = {
  id: 'dealer-card',
  closes: { kind: 'fold', lead: '' },
  run: async (card: any, act: any, host: any): Promise<Record<string, any>> =>
    host?.dealerAct && (await host.dealerAct(card.dealer, act.id)) ? { away: 'done' } : {}
};

if (typeof module !== 'undefined') module.exports = { dealerCard };
