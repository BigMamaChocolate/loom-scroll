// caps: none
// Shuttle (view-model): the plain words of an undo refusal. getUndoRefusal(last, wantedLabel) -> "The last step was a
// task, not a sort." `last` is the undo step that sits on top ({ label, ops }); wantedLabel is the label the command
// asked for. The labels the Personal build records are named here (Sort this note?, Note, Screenshot, Task). A
// put-away records the card's key as its label, so a key (or a step made only of decisions) is called a put-away and
// never printed. Tested in Node: shuttle/test/gateway/undo-step-words.test.js.
const STEP_WORDS: Record<string, string> = {
  'Sort this note?': 'sort',
  Note: 'note',
  Screenshot: 'screenshot',
  Task: 'task'
};
const PUT_AWAY = 'put-away';
const CARD_KEY = /[:|/]/;
const QUESTION_MARK = /\?$/;
const VOWEL = /^[aeiou]/i;

type UndoStep = { label: string; ops: { kind: string }[] };

const getWordsOfLabel = (label: string): string => {
  if (Object.prototype.hasOwnProperty.call(STEP_WORDS, label)) return STEP_WORDS[label];
  return CARD_KEY.test(label) ? PUT_AWAY : label.replace(QUESTION_MARK, '').toLowerCase();
};

const getIsOnlyDecisions = (step: UndoStep): boolean =>
  step.ops.length > 0 && step.ops.every((operation) => operation.kind === 'decision');

const getStepWords = (step: UndoStep): string =>
  Object.prototype.hasOwnProperty.call(STEP_WORDS, step.label) || !getIsOnlyDecisions(step)
    ? getWordsOfLabel(step.label)
    : PUT_AWAY;

const withArticle = (words: string): string => (VOWEL.test(words) ? 'an ' : 'a ') + words;

/** @returns {string} what to tell the person when the last step is not the kind of step they asked to undo */
const getUndoRefusal = (last: UndoStep, wantedLabel: string): string =>
  `The last step was ${withArticle(getStepWords(last))}, not ${withArticle(getWordsOfLabel(wantedLabel))}.`;

if (typeof module !== 'undefined') module.exports = { getUndoRefusal };
