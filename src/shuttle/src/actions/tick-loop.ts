// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `tick-loop`, Done on an open-loop card: the host ticks the loop in its note
// (host.tickLoop); once it is ticked the card goes as done, else it stays. Registry: actions.ts. Tested in Node:
// shuttle/test/actions/actions.test.js.
const tickLoop = {
  id: 'tick-loop',
  closes: { kind: 'done', lead: 'tick' },
  run: async (card: any, _act: any, host: any): Promise<Record<string, any>> =>
    host?.tickLoop && (await host.tickLoop(card.loop)) ? { away: 'done' } : {}
};

if (typeof module !== 'undefined') module.exports = { tickLoop };
