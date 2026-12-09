// caps: none
// Tapestry (pure): how a phone card closes. getCloseKind(card, act) says which act folds the card and how:
// { kind, lead }, or null when the act closes nothing (Open note, Ask, Explain...). kind: 'done' (the plain fold, after
// its tick), 'later' (slides a little right as it folds: set aside), 'never' (folds in place) or 'fold'. lead: what
// plays before the fold: 'tick' (Done: a tick draws on the button), 'tuck' (Keep on a screenshot: the thumbnail tucks
// into the card) or ''. isClosingOutcome(outcome) says whether what the act returned really puts the card away (else
// the card comes back). The times are here too. Tested in Node: tapestry/test/home/home-close-kind.test.js.
const { resolveAction, CLOSES_OF } = require('../../../shuttle/src/actions/actions.ts');

/** The fold: the card's bottom edge rises to its top (clip-path), then it fades a little. */
const FOLD_MS = 300;
/** The Done tick draws on the button. */
const TICK_MS = 220;
/** The screenshot thumbnail tucks into the card. */
const TUCK_MS = 260;
/** The cards below slide up. */
const FLIP_MS = 300;
/** The "..." list goes back into its button. */
const MENU_OUT_MS = 120;

type Kind = { kind: 'done' | 'later' | 'never' | 'fold'; lead: 'tick' | 'tuck' | '' };

/** How the card closes for this act, or null when the act closes nothing. */
function getCloseKind(card: any, act: { id: string; path?: string } | undefined): Kind | null {
  if (!act || !act.id) return null;
  return CLOSES_OF[resolveAction(card || {}, act)] || null;
}

/** Whether the outcome of an act puts the card away (put away, hidden by the command, or the next one shown). */
function isClosingOutcome(outcome: { away?: unknown; gone?: unknown; next?: unknown } | undefined): boolean {
  return !!outcome && !!(outcome.away || outcome.gone || outcome.next);
}

if (typeof module !== 'undefined')
  module.exports = {
    getCloseKind,
    isClosingOutcome,
    FOLD_MS,
    TICK_MS,
    TUCK_MS,
    FLIP_MS,
    MENU_OUT_MS
  };
