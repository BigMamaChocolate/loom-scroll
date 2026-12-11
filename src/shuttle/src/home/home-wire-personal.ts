// caps: notes-read, notes-write, hub-read
// Shuttle: Home's wiring for the Personal build: the jobs, mappers and conventions handed to the shared wiring
// (home-wire-core.ts). The general ones, and the event and project ones: an event is a note with type: event and a
// date:, and it fills Next event, the filed event (Capture), the open loops, the person and the recap names; a project
// fills the shelf. There is no draft job.
// getWhPersonalHomeWire(plugin, { now?, setTimer?, clearTimer? }) -> the same object as getWhHomeWire (see
// home-wire-core.ts); setDraft does nothing here.
// The jobs and mappers are a pick of tags (home-wire-personal-pick.ts), resolved from the registry into
// home-wire-personal-picked.ts by node dev/tools/registry.js, so this file lists no job or mapper by name.
const { getWhHomeWireWith } = require('./home-wire-core.ts');
const { LOOM_CONV_PERSONAL } = require('./vault-conventions-personal.ts');
const { PICKED_JOBS, PICKED_MAPPERS } = require('./home-wire-personal-picked.ts');
const { getAccountedCards } = require('./home-accounts.ts');
const { getConvWithTagTable } = require('./tag-conv.ts');

// the dealer job is picked like the rest; the shared wiring also needs it by name for the deal
const dealerJob = PICKED_JOBS.find((job) => job.id === 'dealer');
// (accounts: tags as accounts stamp and filter the cards; the Work build has no such part)
const getParts = (plugin) => ({
  // (the tag table too: a note with the card's own tag, #decision, fills that card with an AI chosen as with it Off)
  conv: getConvWithTagTable(LOOM_CONV_PERSONAL, plugin),
  jobs: PICKED_JOBS,
  mappers: PICKED_MAPPERS,
  dealerJob,
  accounts: getAccountedCards,
  canMerge: true, // (the One note or two? card offers Merge; the Work build passes nothing)
  // (Capture holds the Todos card here: when empty it does not ask for an event, whose card it no longer shows)
  hintLabels: { Capture: 'Todos' }
});
// (and with no open todo and no card for the seat, the Capture seat holds its place as a quiet tile: no Todos card, no
// header, no hint; Home reads this)
const QUIET_SEATS = ['capture'];

/**
 * @param {any} plugin
 * @param {{ now?: () => number, setTimer?: (fn: () => void, ms: number) => any, clearTimer?: (handle: any) => void }}
 * [options]
 */
function getWhPersonalHomeWire(plugin, options) {
  return Object.assign(getWhHomeWireWith(getParts(plugin), plugin, options), { quietSeats: QUIET_SEATS });
}

if (typeof module !== 'undefined') module.exports = { getWhPersonalHomeWire };
