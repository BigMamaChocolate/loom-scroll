// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `show-newer` (the card button id `newer`): "the newer one is right" on a
// contradiction; the card is put away as done.
// Registry: actions.ts. Tested in Node: shuttle/test/actions/actions.test.js.
const showNewer = {
  id: 'show-newer',
  closes: { kind: 'fold', lead: '' },
  run: async (): Promise<Record<string, any>> => ({ away: 'done' })
};

if (typeof module !== 'undefined') module.exports = { showNewer };
