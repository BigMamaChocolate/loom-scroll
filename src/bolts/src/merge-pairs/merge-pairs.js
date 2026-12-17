// caps: none
// Merge pairs (from Worldkeeper): pages that are probably the same thing, found from vectors and names, offered as a
// card to merge (Worldkeeper's World.mergePage does the merge). The feature is createPairs(needs) at the end; usePairs
// stays for the plugins that still pass what they read from the plugin.
// Group 1, part B: likely duplicate pages. Same-type pages whose picture of the world (page vector) is close and whose
// names overlap (one name inside the other, e.g. Milo / Milo Moore, or a small spelling difference). ONE pair at a
// time, as a Desk card (source "pairs", band 30). Nothing changes until the author presses a Merge button, which is
// the existing World.mergePage (facts move, aliases and links follow, the old page goes to Obsidian's trash). "Not the
// same" and Later are the shell's memory. The thresholds are guesses (no score is ever shown).
// Tested in Node (test/merge-pairs/merge-pairs.test.js).

// what this module reads from the plugin that uses it (each plugin carries its own copy of the kit)
// kit requires (dev/tools/to-modules.js)
const { getKtNameKey, ktNameTokens } = require('../text/text.ts');
const { undoRecordWorld, undoWorldOp } = require('../undo/undo.ts');
const { WordsQuery, getCloseness } = require('../world/world-closeness.js');

const pairsUseOpts = {};
/** @param {object} options what the plugin hands over (read by getters) */
function usePairs(options) {
  Object.defineProperties(pairsUseOpts, Object.getOwnPropertyDescriptors(options));
}

const MIN_SPELLING_LENGTH = 5; // names shorter than this are not compared by spelling
const MAX_SPELLING_DISTANCE = 2; // letters that may differ for "a small spelling difference"
const NAME_SIGNAL_MIN = 0.55; // a closeness that counts when the names overlap
const CLOSE_ENOUGH = 0.9; // a closeness that counts on its own
const NAME_SIGNAL_BONUS = 0.15; // what overlapping names add to a pair's score
const PAIR_PRIORITY = 30; // the Desk band of the card

/** @returns {number} the cosine of two vectors (0 when either is all zeros) */
function getPairsCos(left, right) {
  let dot = 0;
  let leftSquares = 0;
  let rightSquares = 0;
  for (let index = 0; index < left.length; index++) {
    dot += left[index] * right[index];
    leftSquares += left[index] * left[index];
    rightSquares += right[index] * right[index];
  }
  return leftSquares && rightSquares ? dot / Math.sqrt(leftSquares * rightSquares) : 0;
}

/** @returns {number} the edit distance of two strings (one letter added, dropped or changed counts one) */
function getPairsDist(left, right) {
  const row = Array.from({ length: right.length + 1 }, (_, column) => column);
  for (let line = 1; line <= left.length; line++) {
    let previous = row[0];
    row[0] = line;
    for (let column = 1; column <= right.length; column++) {
      const above = row[column];
      const change = left[line - 1] === right[column - 1] ? 0 : 1;
      row[column] = Math.min(row[column] + 1, row[column - 1] + 1, previous + change);
      previous = above;
    }
  }
  return row[right.length];
}

/** @returns {boolean} true when the first name's words sit inside the second's, which has more of them */
function getIsSubName(inner, outer) {
  return inner.size >= 1 && outer.size > inner.size && [...inner].every((token) => outer.has(token));
}

/** @returns {boolean} true when one page is called by the other's name (alias, name inside name, near spelling) */
function getPairsNameSignal(first, second) {
  const firstKey = getKtNameKey(first.title);
  const secondKey = getKtNameKey(second.title);
  if (!firstKey || !secondKey) return false;
  const hasAlias = (page, key) => page.aliases.some((alias) => getKtNameKey(alias) === key);
  if (hasAlias(first, secondKey) || hasAlias(second, firstKey)) return true;
  const firstTokens = new Set(ktNameTokens(first.title));
  const secondTokens = new Set(ktNameTokens(second.title));
  if (getIsSubName(firstTokens, secondTokens) || getIsSubName(secondTokens, firstTokens)) return true;
  return (
    Math.min(firstKey.length, secondKey.length) >= MIN_SPELLING_LENGTH &&
    getPairsDist(firstKey, secondKey) <= MAX_SPELLING_DISTANCE
  );
}

/** @returns {string} what a page says about itself: its name and its facts that are not open ideas */
const getPageWords = (page) =>
  [page.title, ...page.facts.filter((fact) => fact.section !== 'idea').map((fact) => fact.text)].join('. ');

/** @returns {number} how alike two pages are: the cosine of their vectors, or, when a page has no vector (no embedder
 * answered), the word score of one page's words against the other's, on the same scale */
function getPairCloseness(world, pair, hasSignal) {
  const { pageOne, pageTwo } = pair;
  const left = world.vectors.get(world.pageKey(pageOne));
  const right = world.vectors.get(world.pageKey(pageTwo));
  if (left && right) return getPairsCos(left, right);
  if (!hasSignal) return 0; // by words only pages whose names already overlap are worth the comparison
  return getCloseness(new WordsQuery(getPageWords(pageOne)), null, {
    title: pageTwo.title,
    text: getPageWords(pageTwo)
  });
}

/** @returns {{a: object, b: object, score: number}[]} all candidate pairs, best first */
function getPairsFound(world) {
  const pages = [...world.pages.values()];
  const out = [];
  for (let first = 0; first < pages.length; first++) {
    for (let second = first + 1; second < pages.length; second++) {
      const pageOne = pages[first];
      const pageTwo = pages[second];
      if (pageOne.type !== pageTwo.type) continue;
      const hasSignal = getPairsNameSignal(pageOne, pageTwo);
      const cos = getPairCloseness(world, { pageOne, pageTwo }, hasSignal);
      if ((hasSignal && cos >= NAME_SIGNAL_MIN) || cos >= CLOSE_ENOUGH)
        out.push({ a: pageOne, b: pageTwo, score: cos + (hasSignal ? NAME_SIGNAL_BONUS : 0) });
    }
  }
  return out.sort((left, right) => right.score - left.score);
}

/** @returns {string} the key a pair is remembered by ("not the same" and Later) */
const getPairsKey = (pair) => 'pair:' + [pair.a.title, pair.b.title].sort().join('|');

/** @returns {string} the first fact of a page that is not an open idea */
const getPairsFirst = (page) => {
  const fact = page.facts.find((entry) => entry.section !== 'idea');
  return fact ? fact.text : '(no facts yet)';
};

// ---- the feature (contract: dev\docs\kit-feature-contract.md) ----
// createPairs(needs) -> { id, moments, offer, act, undo }. One pair of probably-the-same pages at a time; merging
// happens only on a press.
// Needs: world is the World (kit world.js), or a function that gives it (pages, vectors, rev, mergePage, store, state);
// skip is a function from a card to true for a pair the person said is not the same (the plugin's own "Not the
// same" memory), and ctx.skip does the same per call; words is any of PAIRS_WORDS below; id is this instance's id
// (default "pairs"; card keys start with it).
// Moment: asked (ctx.skip). offer is synchronous (no model) and gives [] when there is no vector index or no pair.
// Card: title, why, lines (the first fact of each page), data { keep, other, oldKey } and actions keep (the shorter
// name stays) / other. The merge is one undo step: every note it edits or trashes is recorded (undo.js), so undo puts
// the pages back. "Not the same" is the plugin queue's memory, not an action here.
const PAIRS_WORDS = {
  title: 'These two pages may be the same',
  why: (keep, other) =>
    `${keep} and ${other} look alike. Merging keeps one page and its facts; the other name becomes an alias.`,
  keepLabel: (title) => `Keep ${title}`,
  merged: (from, target, report) =>
    `${from} is now part of ${target}: ${report.moved} facts moved, ${report.relinked} notes relinked.`,
  stopped: (msg) => 'The merge stopped: ' + msg,
  noFacts: '(no facts yet)'
};

/** @returns {{path: string, title: string}} the part of a page a card keeps */
const getPageRef = (page) => ({ path: page.path, title: page.title });

/** @returns {object} the card for one pair; the shorter name stays by default */
function getPairCard(pair, parts) {
  const { recordId, width } = parts;
  const getFirst = (page) => {
    const fact = page.facts.find((entry) => entry.section !== 'idea');
    return fact ? fact.text : width.noFacts;
  };
  const [keep, other] = pair.a.title.length <= pair.b.title.length ? [pair.a, pair.b] : [pair.b, pair.a];
  return {
    key: recordId + ':' + [pair.a.title, pair.b.title].sort().join('|'),
    source: recordId,
    priority: PAIR_PRIORITY,
    title: width.title,
    why: width.why(keep.title, other.title),
    lines: [keep.title + ': ' + getFirst(keep), other.title + ': ' + getFirst(other)],
    data: { keep: getPageRef(keep), other: getPageRef(other), oldKey: getPairsKey(pair) },
    actions: [
      { id: 'keep', label: width.keepLabel(keep.title), primary: true },
      { id: 'other', label: width.keepLabel(other.title) }
    ]
  };
}

function createPairs(needs) {
  const options = needs || {};
  const recordId = options.id || 'pairs';
  const width = Object.assign({}, PAIRS_WORDS, options.words || {});
  const getWorld = () => (typeof options.world === 'function' ? options.world() : options.world);
  let signature = null;
  let list = [];

  function offer(moment, context) {
    if (moment !== 'asked') return [];
    const world = getWorld();
    if (!world || !world.vectors) return [];
    const now = world.rev + ':' + world.pages.size;
    if (signature !== now) {
      signature = now;
      list = getPairsFound(world);
    }
    const skip = (context && context.skip) || options.skip || (() => false);
    for (const entry of list) {
      if (!world.pages.has(entry.a.path) || !world.pages.has(entry.b.path)) continue;
      const card = getPairCard(entry, { recordId, width });
      if (!skip(card)) return [card];
    }
    return [];
  }

  async function act(card, actionId, context) {
    if (actionId !== 'keep' && actionId !== 'other') return { done: false };
    const cardData = card.data || {};
    const record = (context && context.rec) || (() => {});
    const [stay, gone] = actionId === 'keep' ? [cardData.keep, cardData.other] : [cardData.other, cardData.keep];
    try {
      const report = await undoRecordWorld(getWorld(), record, () => getWorld().mergePage(gone.path, stay.path));
      return { done: true, said: width.merged(gone.title, stay.title, report) };
    } catch (error) {
      return { done: false, said: width.stopped(error && error.message) };
    }
  }

  const undo = (operation) => undoWorldOp(getWorld(), operation);
  return { id: recordId, moments: ['asked'], offer, act, undo };
}

if (typeof module !== 'undefined')
  module.exports = {
    usePairs,
    getPairsCos,
    getPairsDist,
    getPairsNameSignal,
    pairsFind: getPairsFound,
    getPairsFound,
    getPairsKey,
    getPairsFirst,
    createPairs,
    PAIRS_WORDS
  };
