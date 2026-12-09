// caps: none
// Shuttle feed (view-model side): turns fresh findings into cards for one channel. Used by createLoom (core.js).
// makeLoomPresenter(env) -> { present(channel, host) -> [Card], visible(finding) -> bool }.
//   env needs: mappers (array), store, decisions, metas, staleIds, words, now(), log(text).
// Findings that are stale are never shown. Each mapper of the channel gets the findings of its kinds; cards it returns
// must pass
// loomCheck.card (a bad one is dropped and logged); a card whose key has the decision done or never, or later with
// until in the future, is dropped. A mapper that throws is logged and skipped, so one bad mapper never blanks the
// screen. A model Best guess card about a note a tag card already shows is left out (drop-repeated-notes.ts).
// kit requires (dev/tools/to-modules.js)
const { loomCheck } = require('../../../bolts/src/contracts/contracts.ts');
const { getDecisionIsPutAway } = require('../../../bolts/src/decisions/decisions.ts');
const { getCardsWithoutRepeatedNotes } = require('./drop-repeated-notes.ts');
/**
 * @param {any} env
 */
function makeLoomPresenter(env) {
  const getNoteOf = (path) => env.metas.get(path) || null;
  const getVisible = (finding) => !env.staleIds.has(finding.id) && !env.store.isStale(finding, getNoteOf);

  function getDismissed(card) {
    return getDecisionIsPutAway(env.decisions.get(card.key), env.now());
  }

  function getCardsOf(mapper, host) {
    const findings = env.store.byKind(mapper.kinds).filter(getVisible);
    try {
      return mapper.present(findings, { words: env.words, decisions: env.decisions, now: env.now(), host });
    } catch (error) {
      env.log(`mapper ${mapper.id} failed: ${error && error.message}`);
      return [];
    }
  }

  function present(channel, host) {
    const cards = [];
    for (const mapper of env.mappers.filter((each) => each.channel === channel)) {
      for (const card of getCardsOf(mapper, host)) {
        const problems = loomCheck.card(card);
        if (problems.length) env.log(`mapper ${mapper.id} dropped a card: ${problems.join('; ')}`);
        else if (!getDismissed(card)) cards.push(card);
      }
    }
    return getCardsWithoutRepeatedNotes(cards);
  }

  return { present, visible: getVisible };
}

if (typeof module !== 'undefined') module.exports = { makeLoomPresenter };
