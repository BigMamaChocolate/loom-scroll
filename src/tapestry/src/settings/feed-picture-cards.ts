// caps: none
// Tapestry (view logic): the made-up cards of the Cards page's picture. The shown cards, top first, in the list's order
// and colours; a hidden card is left out; at most nine cards on a desktop and three on a phone. Each card has the
// fields Home's card drawing reads, with the card type's name as its title; nothing here is a note of the user's. Pure.
//   getFeedPicture(rows, limit) -> { cards, caption, emptyLine } (emptyLine is '' unless every card is hidden)
// Tested in Node: tapestry/test/settings/feed-picture-cards.test.js.

const CAPTION = 'Your feed, top first. Hidden cards are not shown.';
const EMPTY_LINE = 'Every card is hidden';

type Row = { id: string; name: string; colour: string; isShown: boolean };

function getSampleCard(row: Row) {
  return {
    type: row.id,
    shape: 'plain',
    size: 'narrow',
    tag: '',
    title: row.name,
    text: '',
    actions: [],
    tone: row.colour === 'usual' ? '' : row.colour,
    isWordsOnly: true,
    hasThumb: false,
    isDim: false
  };
}

function getFeedPicture(rows: Row[], limit: number) {
  const cards = rows
    .filter((row) => row.isShown)
    .slice(0, limit)
    .map(getSampleCard);
  return { cards, caption: CAPTION, emptyLine: cards.length ? '' : EMPTY_LINE };
}

if (typeof module !== 'undefined') module.exports = { getFeedPicture };
