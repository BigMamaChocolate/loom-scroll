// caps: none
// Shuttle (mapping): the words of an empty Home card for the view, which may not reach the bolts itself. The words are
// the pure empty-hint bolt's (tested in bolts/test/empty-hint/empty-hint.test.js).
// getEmptyHint(label, outcomeOf?) -> { line, button, sample? } | null. A card that only a model fills reads the last
// outcome of its job (outcomeOf(jobId), the runner's): when the run could not reach Ollama the card says so, not
// "Fills from your events." (run-outcome.ts decides what counts as down). The other cards keep their words.
const { getEmptyHint: getHintOf } = require('../../../bolts/src/empty-hint/empty-hint.js');
const { getEmptyCardSample } = require('../../../bolts/src/tag-cards/tag-cards.ts');
const { getEmptyWhy } = require('../view-models/run-outcome.ts');

/** The model job behind each card that only the model fills (the rest fill from notes). */
const MODEL_JOB_OF: Record<string, string> = { 'Best guess': 'questions' };

type OutcomeOf = (jobId: string) => { isOk: boolean; error?: unknown } | undefined;

function getEmptyHint(label: string, outcomeOf?: OutcomeOf) {
  const jobId = Object.prototype.hasOwnProperty.call(MODEL_JOB_OF, label) ? MODEL_JOB_OF[label] : '';
  const why = jobId && outcomeOf ? getEmptyWhy(outcomeOf(jobId)) : '',
    hint = getHintOf(label, why),
    sample = why ? null : getEmptyCardSample(label);
  // (Best guess and Contradictions: the sample is the tag-cards bolt's; the model-down and cloud-down lines get none)
  if (!sample || hint?.sample) return hint;
  return { line: '', button: null, ...hint, sample };
}

if (typeof module !== 'undefined') module.exports = { getEmptyHint };
