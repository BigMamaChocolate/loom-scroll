// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `shot-park`, Park on a "New screenshot" card: the text is parked, then
// one command marks the note parked (home/shot-choice.ts). Registry: actions.ts. Tested in Node:
// shuttle/test/actions/actions.test.js.
const { runShotChoice } = require('../home/shot-choice.ts');

// The command id the host runs (the same as its id), and the fixed words said after it.
const COMMAND = 'shot-park';
const shotPark = {
  id: 'shot-park',
  command: COMMAND,
  said: 'Parked.',
  closes: { kind: 'fold', lead: '' },
  run: (card: any, _act: any, host: any) => runShotChoice(card, COMMAND, host)
};

if (typeof module !== 'undefined') module.exports = { shotPark };
