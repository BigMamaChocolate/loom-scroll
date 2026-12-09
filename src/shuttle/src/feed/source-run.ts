// caps: none
// Shuttle: the rule "at most two cards in a row from one source", in one place. Pure, no Obsidian (tested in Node:
// shuttle/test/shared/feed/source-run.test.js).
// Four things use it: Work Home's feed order (feed-order.js: whOrderFeed, whSpreadSources), Work Home's set builder
// (sets.js: whCanTake) and the card queue (one-thing-shell.js: ShellQueue).
//  sourceRunBlocked(sources) the source that may not come next: the last two of `sources` are the same. A card with no
//  source (undefined, '', null) never blocks.
//  sourceRunNextIndex(queue, sources) where to take the next card from `queue` ([{ source }]): the first card, unless
//  its source is blocked, then the first one that is not.
//                                  Only the blocked source left: the first card (show it rather than hide it).
//  sourceRunSpread(cards) the cards in their order, with no source three times in a row where another card can come
//  between.

const SOURCE_RUN_MAX = 2;

/** @param {any[]} sources @returns {any} the source that may not come next, or null */
function runSourceBlocked(sources) {
  const count = sources.length;
  return count >= SOURCE_RUN_MAX && sources[count - 1] === sources[count - SOURCE_RUN_MAX] && sources[count - 1]
    ? sources[count - 1]
    : null;
}

/** @param {{ source?: any }[]} queue @param {any[]} sources the sources already dealt, oldest first @returns
 * {number} */
function runSourceNextIndex(queue, sources) {
  const blocked = runSourceBlocked(sources);
  if (!blocked) return 0;
  const found = queue.findIndex((card) => card.source !== blocked);
  return found < 0 ? 0 : found;
}

/** @param {{ source?: any }[]} cards @returns {any[]} */
function runSourceSpread(cards) {
  const queue = cards.slice(),
    out = [];
  while (queue.length)
    out.push(
      queue.splice(
        runSourceNextIndex(
          queue,
          out.map((card) => card.source)
        ),
        1
      )[0]
    );
  return out;
}

if (typeof module !== 'undefined')
  module.exports = { SOURCE_RUN_MAX, runSourceBlocked, runSourceNextIndex, runSourceSpread };
