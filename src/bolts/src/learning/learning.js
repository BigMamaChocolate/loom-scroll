// caps: notes-read
// Bolts (model) job `learning` (kind learning; subject: the note path): the first three list lines under the first
// heading of a `type: learning` note (or one in a Learning/ folder); a Zettel gives its name and its own first lines.
// With conv.frontMatterMarks (Personal) only `type: learning` picks a note, and its words are its first three body
// lines (headings and callouts are no words). The body never decides whether the card exists: a note with no such
// lines still gives a finding, titled by the note name, with no list.
// data: basename, title (the heading), folder, list [plain text, at most three], mtime. quotes: each list line with
// its line number. Newest note first.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { getPlain, getFolderOf } = require('../zones/zones.js');
const { getIsZettel, getOwnLines, getLearningLines } = require('../zones/zones-text.js');
const { getLoomNoteLines } = require('../note-lines/note-lines.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const LIST_LIMIT = 3;
// (Personal: front matter picks the note, never its folder or a Zettel tag)
/** @param {any} note @param {any} conv @returns {boolean} */
const getIsTyped = (note, conv) => String(note.fm.type || '').toLowerCase() === conv.learning.type;
/** @param {any} conv @returns {boolean} */
const getIsStrict = (conv) => !!(conv && conv.frontMatterMarks);
const HEADING = /^#{1,6}\s+(.*)$/;
const LIST_LINE = /^\s*(?:[-*+]|\d+[.)])\s+(.+)$/;
/** @type {import('../contracts/contracts-types.ts').Job & Record<string, any>} */
const loomJobLearning = {
  id: 'learning',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['learning'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 30,
  caps: ['notes-read'],
  reads: (note, conv) =>
    getIsStrict(conv)
      ? getIsTyped(note, conv)
      : getIsTyped(note, conv) || conv.learning.folder.test(note.path) || getIsZettel(note, conv),
  /** @param {string} text the note @param {string} basename its name
   * @returns {{ title: string, list: { number: number, text: string }[] } | null} a Zettel's explainer: its name, and
   * the first three of its own lines (before its first heading, so never its Related or Log links) */
  zettelExplainerOf(text, basename) {
    const entries = getLoomNoteLines(text);
    const list = getOwnLines(entries.map((entry) => entry.text))
      .map((line) => ({ number: entries[line.index].number, text: getPlain(line.text) }))
      .filter((line) => line.text)
      .slice(0, LIST_LIMIT);
    return list.length ? { title: basename, list } : null;
  },
  /** @param {string} text the note @param {string} basename its name
   * @returns {{ title: string, list: { number: number, text: string }[] }} a typed note's explainer (Personal): its
   * name, and the first three of its body lines; with none, an empty list (the card is still made) */
  typedExplainerOf(text, basename) {
    const entries = getLoomNoteLines(text);
    const list = getLearningLines(entries.map((entry) => entry.text))
      .map((line) => ({ number: entries[line.index].number, text: getPlain(line.text) }))
      .filter((line) => line.text)
      .slice(0, LIST_LIMIT);
    return { title: basename, list };
  },
  /** @returns {{ title: string, list: { number: number, text: string }[] } | null} the first heading and the list
   * lines under it (null when the note has no heading or no list lines there) */
  explainerOf(text) {
    let title = '';
    const list = [];
    for (const entry of getLoomNoteLines(text)) {
      const heading = HEADING.exec(entry.text);
      if (heading && title) break;
      if (heading) title = getPlain(heading[1]);
      const item = title ? LIST_LINE.exec(entry.text) : null;
      const plain = item ? getPlain(item[1]) : '';
      if (plain && list.length < LIST_LIMIT) list.push({ number: entry.number, text: plain });
    }
    return title && list.length ? { title, list } : null;
  },
  async run(ctx) {
    const found = [];
    for (const note of ctx.notes) {
      if (getIsStrict(ctx.conv) && !getIsTyped(note, ctx.conv)) continue;
      const text = await ctx.read(note.path);
      const explainer = getIsStrict(ctx.conv)
        ? loomJobLearning.typedExplainerOf(text, note.basename)
        : getIsZettel(note, ctx.conv)
          ? loomJobLearning.zettelExplainerOf(text, note.basename)
          : loomJobLearning.explainerOf(text);
      if (!explainer) continue;
      found.push(
        makeLoomFinding(loomJobLearning, {
          kind: 'learning',
          subject: note.path,
          note,
          text,
          data: {
            basename: note.basename,
            title: explainer.title,
            folder: getFolderOf(note.path),
            list: explainer.list.map((item) => item.text),
            mtime: note.mtime
          },
          quotes: explainer.list.map((item) => ({ text: item.text, path: note.path, line: item.number })),
          now: ctx.now
        })
      );
    }
    return found.sort((first, second) => second.data.mtime - first.data.mtime);
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobLearning };
