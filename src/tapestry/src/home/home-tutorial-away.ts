// caps: none
// Tapestry (view-model): when a card button the person pressed was Later or Never, the tutorial "Pick Later or Never"
// must tick, whichever card it was on. Most cards put themselves away through the view's putAway, which already tells
// the tutorial; a tag card (Decision, Contradictions) edits its note's tag instead and a card may answer in another
// way. This says which presses still have to be told.
//   getAwayWordToTell(act, outcome) -> 'later' | 'never' | '' (nothing to tell: another button, a failed press, or
//   an outcome that goes through putAway)
// Pure. Tested in Node: test/home/home-tutorial-away.test.js.
const AWAY_WORDS = ['later', 'never'];

type Outcome = { away?: unknown; error?: unknown } | null | undefined;

/** @returns {string} the word to tell the tutorial for this press, or '' */
function getAwayWordToTell(act: { id?: string } | null | undefined, outcome: Outcome): string {
  const word = String((act && act.id) || '');
  if (!AWAY_WORDS.includes(word)) return '';
  if (outcome && (outcome.away || outcome.error)) return ''; // (putAway tells it; a failed press did nothing)
  return word;
}

if (typeof module !== 'undefined') module.exports = { getAwayWordToTell };
