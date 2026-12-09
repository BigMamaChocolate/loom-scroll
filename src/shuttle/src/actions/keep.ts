// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `keep` (Still open): put away, asked again in two weeks (home/home-away.ts).
// Registry: actions.ts. Tested in Node: shuttle/test/actions/actions.test.js.
const keep = {
  id: 'keep',
  closes: { kind: 'fold', lead: '' },
  run: async (): Promise<Record<string, any>> => ({ away: 'keep' })
};

if (typeof module !== 'undefined') module.exports = { keep };
