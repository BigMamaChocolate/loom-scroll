// caps: notes-read
// Bolts (rules) job `sort-split` (kind sort-proposal; subject: the note path): a long typed note that could be several
// atomic notes. data: { add: {}, why, split: { parts: [{ title, path }] } }. Accept creates one note for each part
// beside the original, each linking back to it, and is one undo step. The finding holds titles and paths, never the
// note's text; applySortProposal cuts the note again with the same getSplitParts (sort-split-parts).
// Only a typed note that nobody else made is split (getSplitIsAllowed). Too short, fewer than SPLIT_MIN_PARTS or more
// than SPLIT_MAX_PARTS sections = no proposal.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { applySortProposal } = require('../sort-apply/sort-apply.js');
const { getSortBody } = require('../sort-rules/sort-rules.js');
const { getSplitIsAllowed, getSplitParts, getSplitPaths } = require('../sort-split-parts/sort-split-parts.js');

const SPLIT_MIN_WORDS = 250;
const SPLIT_MIN_PARTS = 3;
const SPLIT_MAX_PARTS = 8;

const getWordCount = (text) => (text.match(/\S+/g) || []).length;

/** @param {string} text @returns {boolean} */
function getSplitIsWorthIt(text) {
  const count = getSplitParts(text).length;
  return count >= SPLIT_MIN_PARTS && count <= SPLIT_MAX_PARTS && getWordCount(getSortBody(text)) >= SPLIT_MIN_WORDS;
}

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobSortSplit = {
  id: 'sort-split',
  version: 1,
  by: 'rules',
  fresh: 'daily',
  kinds: ['sort-proposal'],
  wakes: ['day-started', 'asked'],
  cap: 20,
  caps: ['notes-read'],
  reads: (note, conv) => getSplitIsAllowed(note, conv),
  apply: applySortProposal,
  async run(ctx) {
    const taken = new Set(ctx.notes.map((note) => note.basename.toLowerCase()));
    // (a note that already has children from a split is not proposed again)
    const splitOff = new Set(
      ctx.notes.map((note) =>
        String((note.fm && note.fm.split_from) || '')
          .replace(/^[[\s"']+|[\]\s"']+$/g, '')
          .toLowerCase()
      )
    );
    const candidates = ctx.notes
      .filter((note) => getSplitIsAllowed(note, ctx.conv) && !splitOff.has(note.basename.toLowerCase()))
      .sort((first, second) => second.mtime - first.mtime);
    const found = [];
    for (const note of candidates) {
      const text = await ctx.read(note.path);
      if (!getSplitIsWorthIt(text)) continue;
      const parts = getSplitParts(text);
      const paths = getSplitPaths(parts, note.path, taken);
      found.push(
        makeLoomFinding(loomJobSortSplit, {
          kind: 'sort-proposal',
          subject: note.path,
          note,
          text,
          data: {
            add: {},
            why: 'Its sections each stand on their own.',
            split: { parts: parts.map((part, index) => ({ title: part.title, path: paths[index] })) }
          },
          now: ctx.now
        })
      );
      if (found.length >= loomJobSortSplit.cap) break;
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobSortSplit, getSplitIsWorthIt };
