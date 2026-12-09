// caps: none
// Tapestry (view logic): the Home box when the plugin has no Ask (plugin.noAsk, true while the AI choice is
// Off). Two modes, Find and Park; Tab cycles those two. With the flag absent every answer here is the one Home always
// gave. The words come from the plugin (plugin.boxWords: home-box-words-ask.ts or home-box-words-no-ask.ts), so this
// file holds no word of Ask. Pure. Tested in Node: tapestry/test/home/home-ask-off.test.js.
//   getBoxNextMode(mode, isAskOff) -> the mode after this one
//   getBoxGuess(guess, isAskOff) -> what Enter will do for a typed line (a question is Find without Ask)
//   getBoxPlaceholder(mode, words), getBoxAria(mode, words) -> the box's words in this mode
//   getPhoneKeptRows(isAskOff) -> the rows the phone list always keeps (Ask and Park, or Park)
const { HOME_MODES, getWhNextMode } = require('./home-model.ts');

const ASK = 'ask';
const NO_ASK_MODES = HOME_MODES.filter((mode: string) => mode !== ASK);
const KEPT_ROWS = { withAsk: 2, withoutAsk: 1 };

/** @returns the mode Tab switches to */
function getBoxNextMode(mode: string, isAskOff?: boolean): string {
  if (!isAskOff) return getWhNextMode(mode);
  const index = NO_ASK_MODES.indexOf(mode);
  return NO_ASK_MODES[(index + 1) % NO_ASK_MODES.length];
}

/** @returns what Enter will do for the line: a guess of ask becomes find when there is no Ask */
function getBoxGuess(guess: string, isAskOff?: boolean): string {
  return isAskOff && guess === ASK ? 'find' : guess;
}

/** @param words the plugin's box words @returns the placeholder of the box in this mode */
function getBoxPlaceholder(mode: string, words: { placeholder: Record<string, string> }): string {
  return words.placeholder[mode] || words.placeholder.find;
}

/** @param words the plugin's box words @returns the aria label of the box in this mode */
function getBoxAria(mode: string, words: { getAria: (mode: string) => string }): string {
  return words.getAria(mode);
}

/** @returns how many rows the phone's results always keep under the matches */
function getPhoneKeptRows(isAskOff?: boolean): number {
  return isAskOff ? KEPT_ROWS.withoutAsk : KEPT_ROWS.withAsk;
}

if (typeof module !== 'undefined')
  module.exports = { getBoxNextMode, getBoxGuess, getBoxPlaceholder, getBoxAria, getPhoneKeptRows };
