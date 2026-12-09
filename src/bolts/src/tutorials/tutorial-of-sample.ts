// caps: none
// Bolts (tutorials): which Sample card gets the "Show me how" button. Only a card that a tutorial really fills: Best
// guess (a #decision note) and Contradictions (a #conflict note), both by "Tag your notes for Loom". Every other
// Sample card (Next event, Person, Next task, Projects, Capture, Open loops, Verbal, Still open?, Look back) has none.
//   getTutorialOfSample(label)   -> the tutorial's id, or '' (a card no tutorial fills)
//   SHOW_ME_HOW                  -> the button's words
// Pure. Tested in Node: test/tutorials/tutorial-of-sample.test.js.
const SHOW_ME_HOW = 'Show me how';

const TUTORIAL_OF_SAMPLE: Record<string, string> = {
  'Best guess': 'tag-your-notes',
  Contradictions: 'tag-your-notes'
};

const getTutorialOfSample = (label: string): string =>
  Object.prototype.hasOwnProperty.call(TUTORIAL_OF_SAMPLE, label) ? TUTORIAL_OF_SAMPLE[label] : '';

if (typeof module !== 'undefined') module.exports = { getTutorialOfSample, SHOW_ME_HOW };
