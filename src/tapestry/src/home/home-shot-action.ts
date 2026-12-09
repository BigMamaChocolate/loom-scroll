// caps: none
// Tapestry (view): Home: what the buttons of a "New screenshot" card do, through the action registry
// (shuttle/src/actions: `shot-keep`, `shot-trim`, `shot-park`, `shot-let-go`). Open note is the card's own path action.
// runWhShotAction(home, request, options) -> Promise<{ gone?: boolean, said?: string, error?: string }>
//   home = the Home wiring ({ channels.command }); request = { card, action }; options = { drop?: number[],
//   park?: (text) => Promise<any>, unpark?: (parked) => Promise<any> }.
// Tested in Node: tapestry/test/home/home-shot-action.test.js.
const { resolveAction, runAction } = require('../../../shuttle/src/actions/actions.ts');

/**
 * @param {any} home @param {{ card: any, action: { id: string } }} request @param {any} [options]
 */
async function runWhShotAction(home: any, request: { card: any; action: { id: string } }, options: any = {}) {
  const { card, action } = request;
  if (!action.id.startsWith('shot-') || !resolveAction(card, action).startsWith('shot-')) return {};
  const host = { ...options, command: home?.channels?.command };
  return runAction(card, action, host);
}

if (typeof module !== 'undefined') module.exports = { runWhShotAction };
