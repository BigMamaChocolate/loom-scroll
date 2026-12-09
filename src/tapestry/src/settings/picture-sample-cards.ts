// caps: none
// Tapestry (view logic): the made-up cards and the caption line of the small Home beside the Colours page. The cards
// have the fields Home's card drawing reads; what they say is invented, never a note of the user's. Pure.
//   getHomeCards(rows) -> the first three shown card types, top first, in the list's colours
//   getColoursCaption({ isLight, name }) -> the caption line
// Tested in Node: tapestry/test/settings/picture-sample-cards.test.js.
const { getFeedPicture } = require('./feed-picture-cards.ts');

const MAX_CARDS = 3;

type Row = { id: string; name: string; colour: string; isShown: boolean };

/** @returns the cards of the small Home: the shown card types, top first, at most three */
function getHomeCards(rows: Row[]) {
  return getFeedPicture(rows, MAX_CARDS).cards;
}

function getColoursCaption(look: { isLight: boolean; name: string }): string {
  return look.name + ', when Obsidian is ' + (look.isLight ? 'light' : 'dark') + '.';
}

if (typeof module !== 'undefined') module.exports = { getHomeCards, getColoursCaption };
