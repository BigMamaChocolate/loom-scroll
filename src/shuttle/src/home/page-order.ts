// caps: none
// Shuttle: Work Home's page order. To change the page order, edit this list (WH_PAGE_ORDER), nothing else.
// The blocks run top to bottom: the start box, the Headlines row (the four zones lead it), the Projects shelf, Needs
// you, Learn, Inspiration, Look back, the end card.
//  id        the block's name; a feed row's id is also the row key whRowKey gives a set (look.js, rows.js)
//  feedRow   true: the feed's sets are grouped under this row (the Bold row sort follows this order)
//  zones     the four zones (now, meeting, since, recent) are a fixed first set of this row
//  headSet whBuildSets builds this row's head set first, whatever the feed order is (Headlines: Contradictions; Needs
//  you: Verbal, 900 to 1240 px; Inspiration: the word trio)
//  shelf     the Projects shelf sits after the block above it
// Readers: sets.js (row sort WH_ROW_ORDER, whPlanRows zones-first rule, whBuildSets head sets), plugin.js drawShelf
// (shelf placement), look.js (default type order WH_FEED_TYPES).

/** @typedef {{ id: string, feedRow?: boolean, zones?: boolean, headSet?: boolean, shelf?: boolean }} WhPageBlock */

/** @type {WhPageBlock[]} */
const WH_PAGE_ORDER = [
  { id: 'start' },
  { id: 'headlines', feedRow: true, zones: true, headSet: true },
  { id: 'projects', shelf: true },
  { id: 'needs', feedRow: true, headSet: true },
  { id: 'learn', feedRow: true },
  { id: 'inspiration', feedRow: true, headSet: true },
  { id: 'back', feedRow: true },
  { id: 'end' }
];

// The default order of the card types (Settings > Your feed): the cards' moment order, which is not the row order. It
// is read off the card-type table (card-types.ts, each row's order).
/** @type {string[]} */
const WH_DEFAULT_TYPE_ORDER = require('../look/card-types.ts')
  .CARD_TYPES.filter((cardType) => cardType.order !== undefined)
  .sort((first, second) => first.order - second.order)
  .map((cardType) => cardType.id);

/** @param {string} flag @returns {string[]} the ids of the blocks that have this flag, in page order */
const getWhBlocksWith = (flag) =>
  WH_PAGE_ORDER.filter((block) => /** @type {any} */ block[flag]).map((block) => block.id);
/** @returns {string[]} the feed rows, top to bottom */
const getWhFeedRows = () => getWhBlocksWith('feedRow');
const whFeedRows = getWhFeedRows;
/** @returns {string} the row the zones lead */
const getWhZonesRow = () => getWhBlocksWith('zones')[0];
const whZonesRow = getWhZonesRow;
/** @returns {string[]} the rows that get a head set, in the order whBuildSets builds them */
const getWhHeadSetRows = () => getWhBlocksWith('headSet');
const whHeadSetRows = getWhHeadSetRows;
/** @param {string} id @returns {string} the block above it (the shelf sits after it) */
function getWhBlockBefore(recordId) {
  const index = WH_PAGE_ORDER.findIndex((block) => block.id === recordId);
  return index > 0 ? WH_PAGE_ORDER[index - 1].id : '';
}

if (typeof module !== 'undefined')
  module.exports = { WH_PAGE_ORDER, WH_DEFAULT_TYPE_ORDER, whFeedRows, whZonesRow, whHeadSetRows, getWhBlockBefore };
