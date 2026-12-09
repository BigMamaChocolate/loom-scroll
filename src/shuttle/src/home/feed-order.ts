// caps: none
// Shuttle: the order of Work Home's feed cards. No Obsidian in it (tested in Node:
// shuttle/test/home/feed-order.test.js).
//  - whOrderFeed(cards): moment order, then at most two cards in a row from one source.
//  - whApplyFeed(cards, feed, orderFn): hidden types go; the rest follow the user's order when they set one, else
//  orderFn (moment order); colour overrides are added.
//  - whSpreadSources(queue): at most two in a row from one source, every card keeps its place otherwise.

const { runSourceSpread } = require('../feed/source-run.ts');

// Moment order: a meeting soon, where you left off, what changed, open loops, then everything else.
const WH_MOMENT_RANK = { meeting: 0, leftoff: 1, changed: 2, loop: 3 };
const OTHER_MOMENT_RANK = 4; // everything else comes after the named moments

/** @param {any[]} cards @returns {any[]} */
function getHomeOrderFeed(cards) {
  const rank = (card) => (card.moment in WH_MOMENT_RANK ? WH_MOMENT_RANK[card.moment] : OTHER_MOMENT_RANK);
  const queue = (cards || [])
    .map((card, i) => ({ card, i }))
    .sort((left, right) => rank(left.card) - rank(right.card) || left.i - right.i)
    .map((posX) => posX.card);
  return runSourceSpread(queue); // (only one source left: it is shown rather than hidden)
}

// cards: [{ type, source, moment, ... }]. Hidden types go; the rest follow the user's order when they set one, else
// moment order.
// Either way at most two in a row from one source (ShellQueue rule). Each card keeps its place within its type.
/** @param {any[]} cards @param {any} feed @param {(cards: any[]) => any[]} orderFn @returns {any[]} */
function applyHomeFeed(cards, feed, orderFn) {
  const settings = feed || {};
  const shown = (cards || []).filter((card) => !(settings.hidden && settings.hidden[card.type]));
  let ordered;
  if (settings.order) {
    const rank = (card) => {
      const k = settings.order.indexOf(card.type);
      return k < 0 ? settings.order.length : k;
    };
    ordered = shown
      .map((card, i) => ({ card, i }))
      .sort((left, right) => rank(left.card) - rank(right.card) || left.i - right.i)
      .map((posX) => posX.card);
    ordered = getWhSpreadSources(ordered);
  } else ordered = orderFn(shown);
  return ordered.map((card) =>
    settings.colour && settings.colour[card.type] ? Object.assign({}, card, { tone: settings.colour[card.type] }) : card
  );
}

/** @param {any[]} queue @returns {any[]} */
function getWhSpreadSources(queue) {
  return runSourceSpread(queue);
}

if (typeof module !== 'undefined')
  module.exports = { WH_MOMENT_RANK, getHomeOrderFeed, applyHomeFeed, getWhSpreadSources };
