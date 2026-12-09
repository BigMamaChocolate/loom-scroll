// caps: none
// Tapestry (pure): the row model of Settings > Cards. Rows come from the saved feed setting (feed.order, feed.hidden,
// feed.colour: the same fields as ever), and each change gives back the new feed setting; nothing here saves or draws.
//   getCardRows(feed, types) -> [{ id, name, colour ('usual' or a tone id), isShown }] in the feed's order
//   getFeedWithColour(feed, cardId, colour) -> the feed with that card's colour set ('usual' takes it out; an
//     unknown colour changes nothing)
//   getFeedWithShown(feed, cardId, isShown) -> the feed with that card shown or hidden
//   getFeedWithOrder(feed, order, defaultOrder) -> the feed with a new order (an order equal to the default is
//     stored as null, as the up/down buttons did)
// Tested in Node: tapestry/test/settings/card-rows.test.js.
const { getWhFeedOrder } = require('../../../shuttle/src/look/look.ts');

const USUAL = 'usual';
const TONE_IDS = ['coral', 'teal', 'shell', 'stone'];

type Feed = { order: string[] | null; hidden: Record<string, boolean>; colour: Record<string, string> };
type CardType = { id: string; name: string };
type CardRow = { id: string; name: string; colour: string; isShown: boolean };

/** @returns one row for each card type, in the feed's order (a type the order does not name follows, in its place) */
function getCardRows(feed: Feed | undefined, types: CardType[]): CardRow[] {
  const byId = new Map<string, CardType>(types.map((type) => [type.id, type]));
  const order = getWhFeedOrder(feed || null) as string[];
  const known = order.filter((typeId) => byId.has(typeId));
  const rest = types.map((type) => type.id).filter((typeId) => !known.includes(typeId));
  return known.concat(rest).map((typeId) => {
    const type = byId.get(typeId) as CardType;
    const colour = feed && feed.colour && feed.colour[typeId];
    const isHidden = !!(feed && feed.hidden && feed.hidden[typeId]);
    return { id: typeId, name: type.name, colour: colour || USUAL, isShown: !isHidden };
  });
}

function getFeedWithColour(feed: Feed, cardId: string, colour: string): Feed {
  if (colour !== USUAL && !TONE_IDS.includes(colour)) return feed;
  const next = { ...feed.colour };
  if (colour === USUAL) delete next[cardId];
  else next[cardId] = colour;
  return { ...feed, colour: next };
}

function getFeedWithShown(feed: Feed, cardId: string, isShown: boolean): Feed {
  const next = { ...feed.hidden };
  if (isShown) delete next[cardId];
  else next[cardId] = true;
  return { ...feed, hidden: next };
}

function getFeedWithOrder(feed: Feed, order: string[], defaultOrder: string[]): Feed {
  const isDefault = order.join() === defaultOrder.join();
  return { ...feed, order: isDefault ? null : order.slice() };
}

if (typeof module !== 'undefined')
  module.exports = { getCardRows, getFeedWithColour, getFeedWithShown, getFeedWithOrder };
