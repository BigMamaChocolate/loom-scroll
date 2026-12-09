// caps: notes-read
// Bolts (model) job `duplicates` (kind duplicate; subject: "first path|second path"): two ordinary notes that look like
// one, found as merge-pairs.js finds likely duplicate pages: the names say the same thing (one inside the other, or a
// small spelling difference) AND the words agree (cosine of the two notes' word counts). The numbers stay inside; no
// score is shown. Meetings, Sources, README and notes typed person, project, learning or decision never pair, nor does
// the engine's raw inbox (Inbox/Raw: a raw note and the note filed from it are not a copy); Tucker's captures in Inbox
// do (that is where the second copy usually is). The 120 newest notes are compared; best pairs first.
// data: first and second, each { path, title, line } (the first line of words under the heading); the pair is in path
// order so the card does not flip when a note changes.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { getPairsCos, getPairsNameSignal } = require('../merge-pairs/merge-pairs.js');
const { ktNameTokens } = /** @type {any} */ (require('../text/text.ts'));
const { getIsMeeting, getPlain } = require('../zones/zones.js');
const { getFolderNames, getAnyOfPattern } = /** @type {any} */ (require('../folder-names/folder-names.ts'));

const { isSourceNote } = require('../source-note/source-note.js');

const getNamesOf = (/** @type {any} */ conv) => getFolderNames(conv && conv.folders);
const { getLoomNoteLines } = require('../note-lines/note-lines.js');
const { makeLoomFinding } = /** @type {any} */ (require('../make-finding/make-finding.ts'));
const { loomHash } = /** @type {any} */ (require('../hash/hash.ts'));
/** @type {any} */
const mergeParts = require('./duplicate-merge.ts');
const POOL = 120;
const MIN_WORD_AGREEMENT = 0.3;
const OTHER_KINDS = /^(person|project|learning|decision|meeting)$/;
/** @type {import('../contracts/contracts-types.ts').Job & Record<string, any>} */
const loomJobDuplicates = {
  id: 'duplicates',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['duplicate'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 5,
  caps: ['notes-read'],
  // (the Merge button of the card: the writes come from a pure file; only the Personal build's card offers it)
  apply: (cmd, ctx) => mergeParts.applyDuplicateMerge(cmd, ctx),
  reads: (note, conv) =>
    !getIsMeeting(note) &&
    !isSourceNote(note, conv) &&
    !getAnyOfPattern([getNamesOf(conv).attachments, getNamesOf(conv).inboxRaw]).test(note.path) &&
    !conv.skippedNames.test(note.basename) &&
    !OTHER_KINDS.test(String(note.fm.type || '').toLowerCase()) &&
    !note.fm.cover,
  /** @returns {string} the first line of words under the heading, plain */
  firstLineOf(/** @type {any} */ text) {
    const lines = getLoomNoteLines(text).map((entry) => entry.text.trim());
    const first = lines.find((line) => line && !/^[#>]/.test(line));
    return first ? getPlain(first.replace(/^([-*]|\d+\.)\s+/, '')) : '';
  },
  /** @returns {Map<string, number>} how often each word of three letters or more is used */
  countsOf(/** @type {any} */ text) {
    const counts = new Map();
    for (const word of ktNameTokens(text)) counts.set(word, (counts.get(word) || 0) + 1);
    return counts;
  },
  /** @returns {number} the cosine of two word counts, over the words they use together */
  agreement(/** @type {any} */ first, /** @type {any} */ second) {
    const words = [...new Set([...first.keys(), ...second.keys()])];
    return getPairsCos(
      words.map((word) => first.get(word) || 0),
      words.map((word) => second.get(word) || 0)
    );
  },
  async run(ctx) {
    const pool = ctx.notes
      .filter((/** @type {any} */ note) => loomJobDuplicates.reads(note, ctx.conv))
      .sort((/** @type {any} */ left, /** @type {any} */ right) => right.mtime - left.mtime)
      .slice(0, POOL);
    const entries = [];
    for (const note of pool) {
      const text = await ctx.read(note.path);
      const title = getPlain(note.basename);
      entries.push({
        note,
        text,
        title,
        line: loomJobDuplicates.firstLineOf(text),
        counts: loomJobDuplicates.countsOf(text)
      });
    }
    const pairs = [];
    for (let left = 0; left < entries.length; left++) {
      for (let right = left + 1; right < entries.length; right++) {
        const pair = loomJobDuplicates.pairOf(entries[left], entries[right]);
        if (pair) pairs.push(pair);
      }
    }
    return pairs.sort((left, right) => right.agreement - left.agreement).map((pair) => pair.finding(ctx));
  },
  /** @returns {{ agreement: number, finding: (ctx: any) => object } | null} the pair when it looks like one note */
  pairOf(/** @type {any} */ left, /** @type {any} */ right) {
    const sameName = getPairsNameSignal({ title: left.title, aliases: [] }, { title: right.title, aliases: [] });
    if (!sameName || !left.line || !right.line) return null;
    const agreement = loomJobDuplicates.agreement(left.counts, right.counts);
    if (agreement < MIN_WORD_AGREEMENT) return null;
    const [first, second] = left.note.path < right.note.path ? [left, right] : [right, left];
    const view = (/** @type {any} */ entry) => ({ path: entry.note.path, title: entry.title, line: entry.line });
    return {
      agreement,
      finding: (ctx) => {
        const found = makeLoomFinding(loomJobDuplicates, {
          kind: 'duplicate',
          subject: first.note.path + '|' + second.note.path,
          note: first.note,
          text: first.text,
          data: { first: view(first), second: view(second) },
          quotes: [
            { text: first.line || first.title, path: first.note.path },
            { text: second.line || second.title, path: second.note.path }
          ],
          now: ctx.now
        });
        found.sources.push({
          path: second.note.path,
          hash: loomHash(second.text),
          mtime: second.note.mtime || 0
        });
        return found;
      }
    };
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobDuplicates };
