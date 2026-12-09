// caps: notes-read
// Bolts (model) job `words` (kind word; subject: the note path): one big word from a project's `theme:`, a decision
// note's first heading,
// or a learning note's title (a Zettel is one), as zones.js did. data: word, mean, kind (theme / decision /
// learning), images.
// Looks only at the 30 newest such notes (conv.scanLimits.words). No dedupe and no "at most two" here: those are the
// mapper's job.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { getPlain, scanNote, getWordOf, getIsProject } = require('../zones/zones.js');
const { getIsZettel } = require('../zones/zones-text.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
/** @type {import('../contracts/contracts-types.ts').Job & Record<string, any>} */
const loomJobWords = {
  id: 'words',
  caps: ['notes-read'],
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['word'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 30,
  /** @param {{ path: string, fm?: any }} note @param {any} [conv] @returns {'theme'|'decision'|'learning'|''} a
   * Zettel (conv.zettel) is a learning note */
  kindOf(note, conv) {
    const type = String((note.fm && note.fm.type) || '').toLowerCase();
    if (getIsProject(note) && note.fm.theme) return 'theme';
    if (type === 'decision' || /(^|\/)Decisions?\//i.test(note.path)) return 'decision';
    if (type === 'learning' || /(^|\/)Learning\//i.test(note.path) || getIsZettel(note, conv)) return 'learning';
    return '';
  },
  reads: (note, conv) => !!loomJobWords.kindOf(note, conv),
  async run(ctx) {
    const pool = ctx.notes
      .filter((/** @type {{ path: string, fm?: any }} */ note) => loomJobWords.kindOf(note, ctx.conv))
      .sort((first, second) => second.mtime - first.mtime)
      .slice(0, ctx.conv.scanLimits.words);
    const found = [];
    for (const note of pool) {
      const kind = loomJobWords.kindOf(note, ctx.conv);
      const text = await ctx.read(note.path);
      const scan = scanNote(text);
      const word =
        kind === 'theme'
          ? getWordOf(note.fm.theme) || getPlain(note.fm.theme)
          : kind === 'decision'
            ? getWordOf(scan.heading || note.basename)
            : getWordOf(note.basename);
      const mean =
        scan.first && getPlain(scan.first).toLowerCase() !== word.toLowerCase()
          ? scan.first
          : kind === 'theme'
            ? 'The theme of ' + note.basename + '.'
            : '';
      if (!word || !mean) continue;
      const payload = { word, mean, kind, images: scan.images };
      const finding = { kind: 'word', subject: note.path, note, text, data: payload, now: ctx.now };
      found.push(makeLoomFinding(loomJobWords, finding));
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobWords };
