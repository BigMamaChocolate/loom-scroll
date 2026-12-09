// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `open`: a button with a path opens that note (Open note, Add to it, Edit, Open both).
// Registry: actions.ts. Tested in Node: shuttle/test/actions/actions.test.js.
const open = { id: 'open', run: async (_card: any, act: any): Promise<Record<string, any>> => ({ open: act.path }) };

if (typeof module !== 'undefined') module.exports = { open };
