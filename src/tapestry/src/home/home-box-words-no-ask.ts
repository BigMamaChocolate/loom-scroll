// caps: none
// Tapestry (view): the words of Home's box and the lines under it when the AI is Off (Find and Park only). The plugin
// hands them to the Home view as plugin.boxWords. Sentence case, no word of Ask. Tested in Node:
// tapestry/test/home/home-box-words-no-ask.test.js.
const PLACEHOLDER = {
  find: 'Find or park something…',
  capture: 'Park a thought…'
};
const ARIA = {
  find: 'Find or park something. Tab switches.',
  capture: 'Park a thought. Tab switches.'
};

const BOX_WORDS_NO_ASK = {
  placeholder: PLACEHOLDER,
  label: 'Find a note or park a thought',
  /** @returns the box's aria label in this mode */
  getAria: (mode: string): string => ARIA[mode] || ARIA.find,
  noteLabel: 'Park', // the small label over a line under the box (here only: why a park could not be made)
  noMatch: 'No title matches. Tab to park it instead.',
  /** @param part what was parked: { id: the path of the note that was made } @returns the line beside Parked */
  getParkedLine: (part: { id: string }): string => {
    const path = part.id;
    const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : 'your vault';
    return `Saved as a note in ${folder}.`;
  }
};

if (typeof module !== 'undefined') module.exports = { BOX_WORDS_NO_ASK };
