// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `shot-trim`, Take them out on a "New screenshot" card: one command with the lines the
// user took out (host.drop; home/shot-choice.ts). Registry: actions.ts. Tested in Node:
// shuttle/test/actions/actions.test.js.
const { runShotChoice } = require('../home/shot-choice.ts');

// The command id the host runs (the same as its id), and the fixed words said after it.
const COMMAND = 'shot-trim';
const shotTrim = {
  id: 'shot-trim',
  command: COMMAND,
  said: 'Kept, without the lines you took out.',
  closes: { kind: 'fold', lead: '' },
  run: (card: any, _act: any, host: any) => runShotChoice(card, COMMAND, host)
};

if (typeof module !== 'undefined') module.exports = { shotTrim };
