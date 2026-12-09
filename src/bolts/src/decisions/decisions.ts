// caps: none
// Bolts (model): your choices on cards (done, never, later, accepted, kept), kept apart from findings (contract D3).
// createDecisions(state) -> { get(key), set(key, decision), clear(key), all() }.
// state = { get() -> data object, save() -> Promise } as in the feature contract; choices live under data.decisions,
// keyed by the card key, so a dismissed card stays dismissed when its note (and so its finding id) changes.
// set/clear return the promise from state.save().
// getDecisionIsPutAway(decision, now) -> true for done, never, or a later that has not run out (the card stays away).

interface DecisionState {
  get: () => any; // TODO(contract: feature state data): the data object has no fixed shape yet
  save: () => Promise<any>;
}

function createDecisions(state: DecisionState) {
  const getDecisionTable = () => {
    const payload = state.get();
    if (!payload.decisions) payload.decisions = {};
    return payload.decisions;
  };
  const get = (key: string) => getDecisionTable()[key] || null;
  const getAll = () => Object.assign({}, getDecisionTable());
  function set(key: string, decision: unknown) {
    getDecisionTable()[key] = decision;
    return state.save();
  }
  function clear(key: string) {
    delete getDecisionTable()[key];
    return state.save();
  }
  return { get, set, clear, all: getAll };
}

function getDecisionIsPutAway(decision: { status?: string; until?: number } | null, now: number): boolean {
  if (!decision) return false;
  if (decision.status === 'done' || decision.status === 'never') return true;
  return decision.status === 'later' && decision.until > now;
}

if (typeof module !== 'undefined') module.exports = { createDecisions, getDecisionIsPutAway };
