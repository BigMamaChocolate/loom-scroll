// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `done`: the card is put away as done (a decision in Loom's store). Done on an open loop
// is `tick-loop`. Registry: actions.ts. Tested in Node: shuttle/test/actions/actions.test.js.
const done = {
  id: 'done',
  closes: { kind: 'done', lead: 'tick' },
  run: async (): Promise<Record<string, any>> => ({ away: 'done' })
};

if (typeof module !== 'undefined') module.exports = { done };
