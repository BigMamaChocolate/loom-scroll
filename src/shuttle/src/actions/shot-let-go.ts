// caps: none
// tested-by: dev/loom/shuttle/test/actions/actions.test.js
// Shuttle (view-model): action `shot-let-go` (the card button and command id `shot-letgo`), Not needed on a "New
// screenshot" card: one command moves it to Let go
// (home/shot-choice.ts). Registry: actions.ts. Tested in Node: shuttle/test/actions/actions.test.js.
const { runShotChoice } = require('../home/shot-choice.ts');

// The command id the host runs (the card button id of Not needed is `shot-letgo`), and the fixed words said after it.
const COMMAND = 'shot-letgo';
const shotLetGo = {
  id: 'shot-let-go',
  command: COMMAND,
  said: 'Moved to Let go.',
  closes: { kind: 'fold', lead: '' },
  run: (card: any, _act: any, host: any) => runShotChoice(card, COMMAND, host)
};

if (typeof module !== 'undefined') module.exports = { shotLetGo };
