// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `shot-keep`, Keep on a "New screenshot" card: one command (home/shot-choice.ts).
// Registry: actions.ts. Tested in Node: shuttle/test/actions/actions.test.js.
const { runShotChoice } = require('../home/shot-choice.ts');

// The command id the host runs (the same as its id), and the fixed words said after it.
const COMMAND = 'shot-keep';
const shotKeep = {
  id: 'shot-keep',
  command: COMMAND,
  said: 'Kept.',
  closes: { kind: 'fold', lead: 'tuck' },
  run: (card: any, _act: any, host: any) => runShotChoice(card, COMMAND, host)
};

if (typeof module !== 'undefined') module.exports = { shotKeep };
