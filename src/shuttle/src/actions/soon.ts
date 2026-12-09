// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `soon`: a button whose action is not built yet (an id no other entry has); the view
// says so with the button's label. Registry: actions.ts. Tested in Node: shuttle/test/actions/actions.test.js.
const soon = {
  id: 'soon',
  run: async (_card: any, act: any): Promise<Record<string, any>> => ({ soon: act.label || act.id })
};

if (typeof module !== 'undefined') module.exports = { soon };
