// caps: none
// Tapestry (view): the words of Home's box and the lines under it when the AI can answer (Find, Ask and Park). The
// plugin hands them to the Home view as plugin.boxWords (home-box-words-no-ask.ts when the AI is Off). Tested in
// Node: tapestry/test/home/home-box-words-ask.test.js.
const MODE_LABEL = { find: 'Find', ask: 'Ask', capture: 'Capture' };
const MODE_HINT = {
  find: 'Enter opens the best match',
  ask: 'Enter asks, answered from your notes',
  capture: 'Enter parks this as a note in Inbox'
};
const PLACEHOLDER = {
  find: 'Find, Ask or Park something…', // the board's own words
  ask: 'Ask your notes something…',
  capture: 'Park a thought…'
};

const BOX_WORDS_ASK = {
  placeholder: PLACEHOLDER,
  label: 'Find a note, ask your notes, or park a thought',
  /** @returns the box's aria label in this mode */
  getAria: (mode: string): string => `${MODE_LABEL[mode]}: ${MODE_HINT[mode]}. Tab switches.`,
  noteLabel: 'Ask', // the small label over a line under the box (what Ask is doing, or why it could not)
  askRow: 'Ask your notes', // the phone's second row
  askNow: 'Ask now', // the quiet button on a card whose job can be asked again
  noMatch: 'No title matches. Tab to ask your notes instead.',
  /** @param part what was parked: { where: 'hub' | 'inbox', id } @returns the line beside Parked */
  getParkedLine: (part: { where: string; id?: string }): string => {
    const path = String(part.id || '');
    if (path.endsWith('-park.md')) {
      const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : 'your vault';
      return `Saved as a note in ${folder}. Loom files it into your notes from there.`;
    }
    return part.where === 'hub'
      ? "In Tucker's inbox. No task was made."
      : "In Scratch, because Tucker's inbox isn't there. No task was made.";
  }
};

if (typeof module !== 'undefined') module.exports = { BOX_WORDS_ASK };
