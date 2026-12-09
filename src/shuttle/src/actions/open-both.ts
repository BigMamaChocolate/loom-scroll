// caps: none
// Shuttle (view-model): action `open-both`: a button with `paths` opens the first note and, beside it, the second (the
// the AI-Off Home Contradictions slot's "Open both"). Registry: actions.ts. Tested in Node:
//   shuttle/test/actions/open-both.test.js.
const openBoth = {
  id: 'open-both',
  run: async (_card: any, act: any): Promise<Record<string, any>> => ({ open: act.paths[0], openAlso: act.paths[1] })
};

if (typeof module !== 'undefined') module.exports = { openBoth };
