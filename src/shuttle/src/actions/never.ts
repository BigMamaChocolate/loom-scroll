// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `never` (the quiet Never link): the card does not come back. Registry: actions.ts.
// Tested in Node: shuttle/test/actions/actions.test.js.
const never = {
  id: 'never',
  closes: { kind: 'never', lead: '' },
  run: async (): Promise<Record<string, any>> => ({ away: 'never' })
};

if (typeof module !== 'undefined') module.exports = { never };
