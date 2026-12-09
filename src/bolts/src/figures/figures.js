// caps: notes-read
// Bolts (model) job `figures` (kind figure; subject: "note path|line text"): a percent or an amount in a note's own
// words with no link, URL or source beside it ("cut onboarding time by 40%"). Rules only; the quote is the line
// itself, word for word, so it needs no model check. A note that links a Sources note (as filed notes do: "created
// from [[...]]") has its source as a whole and is passed over. Outside Meetings, Inbox, Attachments and Sources; the
// 60 newest notes (conv.scanLimits.thin), newest first, lines in their order. Code blocks and front matter are
// skipped.
// data: note (path), basename, figure (as written), line (plain text), number (the line's place in the note).
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { getIsMeeting, getPlain } = require('../zones/zones.js');
const { isSourceNote } = require('../source-note/source-note.js');
const { getLoomNoteLines } = require('../note-lines/note-lines.js');
const { makeLoomFinding } = /** @type {any} */ (require('../make-finding/make-finding.ts'));
const FIGURE = /\d+(?:[.,]\d+)?\s?%|[$€£]\s?\d[\d,]*(?:\.\d+)?/;
const PERCENT_START = /^\d/;
const WORD_OR_DOT = /[\w.]/;

/**
 * The first percent (not glued to a word character or dot before it) or amount, else ''.
 * @param {string} line
 * @returns {string}
 */
function getFirstFigure(line) {
  const scan = new RegExp(FIGURE.source, 'g');
  let found = scan.exec(line);
  while (found) {
    const before = found.index > 0 ? line[found.index - 1] : '';
    if (!PERCENT_START.test(found[0]) || !WORD_OR_DOT.test(before)) return found[0];
    scan.lastIndex = found.index + 1;
    found = scan.exec(line);
  }
  return '';
}
const HAS_SOURCE = /\[\[|\]\(|https?:\/\//i;
const FENCE = /^\s*(```|~~~)/;
const SKIPPED_LINE = /^\s*(#|>|---\s*$)/;
/** @type {import('../contracts/contracts-types.ts').Job & Record<string, any>} */
const loomJobFigures = {
  id: 'figures',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['figure'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 20,
  caps: ['notes-read'],
  // Sources notes are taken too (never checked): a note that links one has its source
  reads: (note, conv) =>
    !getIsMeeting(note) &&
    (isSourceNote(note, conv) || (!conv.skippedFolders.test(note.path) && !conv.skippedNames.test(note.basename))),
  /** @returns {boolean} whether the text links a note whose name is one of these */
  linksAny(/** @type {any} */ text, /** @type {any} */ names) {
    const links = [...text.matchAll(/\[\[([^\]|#]+)/g)];
    return links.some((link) => names.has(link[1].trim().replace(/^.*\//, '')));
  },
  /** @returns {{ figure: string, line: string, number: number }[]} the unsourced figures of a note, in order */
  figuresOf(/** @type {any} */ text) {
    const figures = [];
    let isInCode = false;
    for (const entry of getLoomNoteLines(text)) {
      if (FENCE.test(entry.text)) isInCode = !isInCode;
      if (isInCode || FENCE.test(entry.text) || SKIPPED_LINE.test(entry.text) || HAS_SOURCE.test(entry.text)) continue;
      const found = getFirstFigure(entry.text);
      if (!found) continue;
      const line = getPlain(entry.text.replace(/^\s*[-*]\s+(\[[ xX]\]\s+)?/, ''));
      figures.push({ figure: found.replace(/\s+/g, ''), line, number: entry.number });
    }
    return figures;
  },
  async run(ctx) {
    const sourceNames = new Set(
      ctx.notes
        .filter((/** @type {any} */ note) => isSourceNote(note, ctx.conv))
        .map((/** @type {any} */ note) => note.basename)
    );
    const pool = ctx.notes
      .filter((/** @type {any} */ note) => !isSourceNote(note, ctx.conv) && loomJobFigures.reads(note, ctx.conv))
      .sort((/** @type {any} */ first, /** @type {any} */ second) => second.mtime - first.mtime)
      .slice(0, ctx.conv.scanLimits.thin);
    const found = [];
    for (const note of pool) {
      const text = await ctx.read(note.path);
      if (loomJobFigures.linksAny(text, sourceNames)) continue;
      for (const entry of loomJobFigures.figuresOf(text)) {
        found.push(
          makeLoomFinding(loomJobFigures, {
            kind: 'figure',
            subject: note.path + '|' + entry.line,
            note,
            text,
            data: {
              note: note.path,
              basename: note.basename,
              figure: entry.figure,
              line: entry.line,
              number: entry.number
            },
            quotes: [{ text: entry.line, path: note.path, line: entry.number }],
            now: ctx.now
          })
        );
      }
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobFigures };
