// caps: none
// Shuttle (view-model): the one start card on Home: its words, and the example note its button shows. Pure: the same
// card whatever AI is chosen; nothing here checks whether the person did anything. No counts, no progress.
//   getStartCard(saved) -> { step, tag, title, body, solid, outline, isTall } | null (finished or not begun)
//   START_NOTE_PATH, START_NOTE_TEXT -> the example note "Show me a note" opens (made once, never overwritten)
// Tested in Node: shuttle/test/home/start-card-model.test.js.
const { getStepToShow } = require('../../../bolts/src/first-run/first-run-step.ts');

const START_CARD_WORDS = {
  tag: 'Start',
  title: 'This is Home',
  body:
    'Type in the box to find a note or park a thought. ' +
    'Your notes show up here as cards: add #decision to one and it becomes a Decision card.',
  solid: 'Show me a note',
  outline: ''
};

const START_NOTE_FOLDER = 'Start here';
const START_NOTE_NAME = 'A note becomes a card.md';
const START_NOTE_PATH = `${START_NOTE_FOLDER}/${START_NOTE_NAME}`;
const START_NOTE_TEXT =
  'Keep Fridays meeting-free. #decision\n\nThis note is the example.\nThe tag above is what makes the card.\n';

/** @returns {object | null} the card to draw while it is open, or null when none shows */
function getStartCard(saved: unknown) {
  if (getStepToShow(saved) === 'none') return null;
  return { step: 'home', ...START_CARD_WORDS, isTall: false };
}

if (typeof module !== 'undefined')
  module.exports = {
    getStartCard,
    START_CARD_WORDS,
    START_NOTE_FOLDER,
    START_NOTE_NAME,
    START_NOTE_PATH,
    START_NOTE_TEXT
  };
