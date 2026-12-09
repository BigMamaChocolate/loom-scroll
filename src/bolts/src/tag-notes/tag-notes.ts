// caps: notes-read
// Bolts (model) job `tag-notes` (kind tagged; subject: "<card id>|<note path>"): the Off Home's one rules job. For each
// card above the scroll it takes the notes that carry the card's tag (the table in the plugin's settings, handed in as
// conv.cardTags; tag-pick.ts holds the rule per card) and makes one finding per note: the words the card shows.
// data: card, tag, path, basename, title (the first heading, else the file name), first (first line), lines (the first
//   three), paragraph, quote (the first "> " line), date, time, status, author, mtime, ctime.
// Tags come from the note list's `tags` (Obsidian's metadata cache: front matter and inline). A note tagged
// #loom/never or #done, or with a loom-later date ahead, feeds nothing. Reruns when a note changes or when "asked"
// (the settings page asks it after a tag changes).
// kit requires (dev/tools/to-modules.js)
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { getCleanCardTags } = require('../tag-cards/tag-cards.ts');
const { getTagPick } = require('../tag-pick/tag-pick.ts');
const { getTagNoteText } = require('../tag-note-text/tag-note-text.ts');

const LINE_COUNT = 3;
const getText = (value: unknown): string => (value === undefined || value === null ? '' : String(value).trim());

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobTagNotes = {
  id: 'tag-notes',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['tagged'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted', 'day-started', 'asked'],
  cap: 80,
  caps: ['notes-read'],
  reads: () => true,
  async run(ctx: any) {
    const table = getCleanCardTags(ctx.conv && ctx.conv.cardTags);
    const picked = getTagPick(ctx.notes, table, ctx.now);
    const found = [];
    for (const [card, notes] of Object.entries<any[]>(picked)) {
      for (const note of notes) {
        const text = await ctx.read(note.path);
        const words = getTagNoteText(text);
        const noteData = {
          card,
          tag: table[card],
          path: note.path,
          basename: note.basename,
          title: words.heading || note.basename,
          first: words.first,
          lines: words.lines.slice(0, LINE_COUNT),
          paragraph: words.paragraph,
          quote: words.quote,
          date: getText(note.fm && note.fm.date).slice(0, 'YYYY-MM-DD'.length),
          time: getText(note.fm && note.fm.time),
          status: getText(note.fm && note.fm.status),
          author: getText(note.fm && note.fm.author),
          mtime: note.mtime,
          ctime: note.ctime
        };
        found.push(
          makeLoomFinding(loomJobTagNotes, {
            kind: 'tagged',
            subject: `${card}|${note.path}`,
            note,
            text,
            data: noteData,
            now: ctx.now
          })
        );
      }
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobTagNotes };
