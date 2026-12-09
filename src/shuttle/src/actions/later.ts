// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `later` (the quiet Later link): put away until about a day from now; on a tide card it
// is tide memory (home/home-wire-core.ts putAway). Registry: actions.ts. Tested in Node:
// shuttle/test/actions/actions.test.js.
const later = {
  id: 'later',
  closes: { kind: 'later', lead: '' },
  run: async (): Promise<Record<string, any>> => ({ away: 'later' })
};

if (typeof module !== 'undefined') module.exports = { later };
