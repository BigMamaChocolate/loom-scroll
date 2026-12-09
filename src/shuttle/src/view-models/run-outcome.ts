// caps: local-model
// Shuttle view model (run-outcome): how a model run ended, as yes/no answers, so the cards never hold the error
// classes.
const { Problem, Stopped, getIsModelDown, getIsAiOff } = require('../../../bolts/src/errors/errors.ts');
const { OllamaError } = require('../../../bolts/src/ollama/ollama.ts');
const { ModelError } = require('../../../bolts/src/model-error/model-error.ts');

/** @param {unknown} error anything caught
 * @returns {boolean} true when the person stopped the run */
const isStopped = (error: unknown): boolean => error instanceof Stopped;

/** @param {unknown} error anything caught
 * @returns {boolean} true when the chosen AI (Ollama, Anthropic or Other) could not be reached at all; the name stays
 * because many cards read it */
const isOllamaDown = (error: unknown): boolean => getIsModelDown(error);

/** @param {unknown} error anything caught
 * @returns {boolean} true when the chosen AI failed in any way (down or a bad answer) */
const isOllamaError = (error: unknown): boolean => error instanceof OllamaError || error instanceof ModelError;

/** @param {unknown} error anything caught
 * @returns {boolean} true when the problem is one the person can fix (the message says how) */
const isProblem = (error: unknown): boolean => error instanceof Problem;

/** @returns {Error} the error that ends a run the person stopped */
const getStoppedError = (): Error => new Stopped();

/** @returns {new () => Error} the stop error class, for a bolt that throws it itself (it is handed over, not
 * inspected) */
const stopErrorClass = (): new () => Error => Stopped;

/** @returns {'info' | 'error'} how loudly to tell the person: a run they stopped is only news */
const getNoticeLevel = (error: unknown): 'info' | 'error' => (isStopped(error) ? 'info' : 'error');

/** @returns {boolean} true when the failure leaves the note where it was, so it can be added again later */
const getKeepsNote = (error: unknown): boolean =>
  isStopped(error) || isOllamaDown(error) || isOllamaError(error) || getIsAiOff(error);

/** @returns {'skip-all' | 'skip-current' | 'retry'} what the inbox does next: stopped by hand leaves every waiting
 * note alone, a failed note waits until it is edited, and Ollama being down is tried again later */
const retryPlan = (error: unknown): 'skip-all' | 'skip-current' | 'retry' => {
  if (isStopped(error)) return 'skip-all';
  return isOllamaDown(error) ? 'retry' : 'skip-current';
};

/** @param {{ isOk: boolean, error?: unknown } | undefined} outcome how a job's last run ended (the runner keeps it)
 * @returns {'model-down' | ''} why a card that job fills is empty: 'model-down' when the run could not reach Ollama; ''
 * for anything else, so the card keeps its usual words */
const getEmptyWhy = (outcome?: { isOk: boolean; error?: unknown }): 'model-down' | 'cloud-down' | '' => {
  if (!outcome || outcome.isOk || !isOllamaDown(outcome.error)) return '';
  return (outcome.error as { who?: string }).who === 'ollama' ? 'model-down' : 'cloud-down';
};

module.exports = {
  isStopped,
  isOllamaDown,
  isOllamaError,
  isProblem,
  getStoppedError,
  stopErrorClass,
  getNoticeLevel,
  getKeepsNote,
  retryPlan,
  getEmptyWhy
};
