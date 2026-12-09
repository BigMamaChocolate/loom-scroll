// caps: none
// Shuttle: which row of Work Home a card or a set belongs to, and the row names. No Obsidian in it (tested in Node:
// shuttle/test/home/rows.test.js).
// The order of the rows on the page is page-order.js; this file names them and sorts a card into one.

// ---------- row labels (every row has a label; the names and lines are the approved ones from the synthesis mock)
// ----------
const HOME_ROW_NAMES = {
  start: ['Start here', 'Find, ask or park a thought'],
  headlines: ['Headlines', 'What matters most right now'],
  projects: ['Projects', 'What you are building'],
  needs: ['Needs you', 'Promises, loose ends and people waiting on a reply'],
  learn: ['Learn', 'Explainers and words, in a few lines'],
  inspiration: ['Inspiration', 'A word, a quote and pictures from your Art folder'],
  back: ['Look back', 'Last week, in one read']
};
// Look 2 (the Feed board's rowHead calls): the same keys, the Look 2 labels and sub lines
const HOME_ROW_NAMES_LOOK = {
  start: ['Welcome back', ''],
  headlines: ['Headlines', 'The most pressing, today'],
  projects: ['Projects', 'What you are carrying'],
  needs: ['Needs you', 'Waiting on a word from you'],
  learn: ['Learn', 'One small thing'],
  inspiration: ['Inspiration', 'Something to look at'],
  back: ['Look back', 'What moved']
};
const WH_ROW_OF_TYPE = {
  meeting: 'headlines',
  contra: 'headlines',
  handme: 'headlines',
  recap: 'back',
  explain: 'learn',
  quote: 'inspiration'
};

// The row name of a feed set: the group most of its text cards belong to (a tie goes to the first); only pictures, or a
// word beside pictures, is Inspiration.
// Every other type (open loops, thin notes, people, Tucker and Dealer cards ...) is something that needs the user.
/** @param {any} card @returns {boolean} */
function isPictureCard(card) {
  return Boolean(card.imageOnly || card.type === 'picture' || card.kind === 'picture');
}

/** @param {any} card @param {boolean} isWordInspiration @returns {string} */
function getCardRowKey(card, isWordInspiration) {
  if (card.type === 'word') return isWordInspiration ? 'inspiration' : 'learn';
  return /** @type {Record<string, string>} */ WH_ROW_OF_TYPE[card.type] || 'needs';
}

/** @param {any[]} cards @returns {string} */
function getWhRowKey(cards) {
  const real = (cards || []).filter((card) => card && !card.extra && !card.filler && card.type !== 'filler'),
    tally = /** @type {Record<string, number>} */ {},
    order = [];
  const all = (cards || []).filter((card) => card && card.type !== 'filler' && !card.filler);
  // (a picture from a note counts too: a word beside it is Inspiration, at 800 where no fallback pictures are made)
  const hasPictures = all.some(isPictureCard);
  // a word beside a quote is Inspiration too (the quote card keeps the explainer's Learn row clear of it)
  const hasQuotes = all.some((card) => card.type === 'quote');
  for (const card of real) {
    if (isPictureCard(card)) continue;
    const k = getCardRowKey(card, hasPictures || hasQuotes);
    if (!(k in tally)) {
      tally[k] = 0;
      order.push(k);
    }
    tally[k]++;
  }
  if (!order.length) return 'inspiration';
  return order.reduce((best, k) => (tally[k] > tally[best] ? k : best), order[0]);
}

if (typeof module !== 'undefined')
  module.exports = { HOME_ROW_NAMES, HOME_ROW_NAMES_LOOK, WH_ROW_OF_TYPE, getWhRowKey };
