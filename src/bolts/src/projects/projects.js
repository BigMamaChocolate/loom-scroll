// caps: notes-read
// Bolts (model) job `projects` (kind project; subject: the note path): one finding per open project note (type:
// project, or a cover:, status not closed).
// data: name, status, cover (the cover: property as written), theme, mtime. Notes order, cap 500; the shelf mapper
// sorts and takes eight.
// Each finding's source hash is of the note's text (read for it; the text cache serves it).
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { getIsProject } = require('../zones/zones.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobProjects = {
  id: 'projects',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['project'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 500,
  caps: ['notes-read'],
  reads: (note) => getIsProject(note),
  async run(ctx) {
    const made = [];
    for (const note of ctx.notes) {
      // (the text is read so the source hash is the text's: Home keeps the hash of every note it has read, and a
      // finding holding another hash for its note is hidden as stale, which dropped a project from the shelf once it
      // was edited)
      const text = String((await ctx.read(note.path)) || '');
      const payload = {
        name: note.basename,
        status: note.fm.status || '',
        cover: note.fm.cover || '',
        subtitle: typeof note.fm.subtitle === 'string' ? note.fm.subtitle.trim() : '',
        theme: note.fm.theme || '',
        mtime: note.mtime
      };
      made.push(
        makeLoomFinding(loomJobProjects, {
          kind: 'project',
          subject: note.path,
          note,
          text,
          data: payload,
          now: ctx.now
        })
      );
    }
    return made;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobProjects };
