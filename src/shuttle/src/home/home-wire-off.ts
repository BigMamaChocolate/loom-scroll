// caps: notes-read, notes-write
// Shuttle: Home's wiring while the AI is Off: the same shared wiring as Personal (home-wire-core.ts) with the rule jobs
// only, exactly as on Local. No job calls a model, there is no Dealer and no screenshot job. The two cards a model
// fills on Local (Best guess, Contradictions) are fed by a tag (job tag-notes and mapper tag-feed; the table
// card -> tag is plugin.settings.cardTags), in the slot the model's card had; one whose tag no note carries is an
// empty card saying "Add #tag to a note to fill this." (muted, no button). Every other card keeps its usual empty
// words.
// getWhOffHomeWire(plugin, { now?, setTimer?, clearTimer? }) -> the same object as getWhHomeWire (see
// home-wire-core.ts), plus retag(): the tag-notes job runs again (after a tag changed in settings), the cards redraw.
// The jobs and mappers are a pick of tags (home-wire-off-pick.ts), resolved from the registry into
// home-wire-off-picked.ts by node dev/tools/registry.js, so this file lists no job or mapper by name.
// Tested in Node: shuttle/test/home/home-wire-off.test.js.
const { getWhHomeWireWith } = require('./home-wire-core.ts');
const { LOOM_CONV_PERSONAL } = require('./vault-conventions-personal.ts');
const { PICKED_JOBS, PICKED_MAPPERS } = require('./home-wire-off-picked.ts');
const { getAccountedCards } = require('./home-accounts.ts');
const { getConvWithCardTags } = require('./tag-conv.ts');
const { getEmptyCardLine, getEmptyCardSample } = require('../../../bolts/src/tag-cards/tag-cards.ts');
const { getEmptyHint } = require('./empty-hint-words.ts');

const TAG_JOB = 'tag-notes';

/** @param {any} plugin @returns {(label: string) => any} the empty-card words: "Add #tag to a note to fill this." for a
 * tag-fed card (it says `stays`: the card keeps its seat and its row with no button), else the usual ones */
const makeEmptyHint = (plugin) => (label) => {
  const line = getEmptyCardLine(label, plugin.settings && plugin.settings.cardTags);
  return line ? { line, button: null, stays: true, sample: getEmptyCardSample(label) } : getEmptyHint(label);
};

/**
 * @param {any} plugin
 * @param {{ now?: () => number, setTimer?: (fn: () => void, ms: number) => any, clearTimer?: (handle: any) => void }}
 * [options]
 */
function getWhOffHomeWire(plugin, options) {
  const parts = {
    conv: getConvWithCardTags(LOOM_CONV_PERSONAL, plugin),
    jobs: PICKED_JOBS,
    mappers: PICKED_MAPPERS,
    dealerJob: undefined, // no Dealer while the AI is Off
    accounts: getAccountedCards
  };
  const wire = getWhHomeWireWith(parts, plugin, options);
  // (a tag changed in settings: the job reads the table again)
  return Object.assign(wire, { emptyHintOf: makeEmptyHint(plugin), retag: () => wire.askJob(TAG_JOB) });
}

if (typeof module !== 'undefined') module.exports = { getWhOffHomeWire };
