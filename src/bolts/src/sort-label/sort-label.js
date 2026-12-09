// caps: notes-read
// Bolts (rules) job `sort-label` (kind sort-proposal; subject: the note path): the front matter it would write for a
// note nobody has sorted yet. data: { add: { type?, date?, time?, project? }, why }.
// type: the sorting rules (folder, dated name, key words). date and time: only for a meeting, from the file name or the
// first line. project: one hub by exact name or alias; two matches propose nothing. A key the note already has is never
// proposed. Reads Inbox although Work Home skips it. Accept goes through applySortProposal.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { applySortProposal } = require('../sort-apply/sort-apply.js');
const {
  getSortIsOpen,
  getSortProject,
  getSortType,
  getSortTypeIsFree,
  getSortWhen
} = require('../sort-rules/sort-rules.js');

const isFilled = (value) =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && String(value).trim() !== '';
const isHub = (note, conv) => note.fm && note.fm.type === conv.project.type;

/** @param {any} note @param {string} text @param {{ conv: any, typedAs?: string }} rules @returns {any} */
function getSortWhenLines(note, text, rules) {
  const { conv, typedAs } = rules;
  const isMeeting = (typedAs || note.fm.type) === conv.meeting.type;
  const when = isMeeting ? getSortWhen(note, text) : {};
  const add = {};
  if (when.date && !isFilled(note.fm[conv.meeting.dateField])) add.date = when.date;
  if (when.time && !isFilled(note.fm[conv.meeting.timeField])) add.time = when.time;
  return { add, why: add.date ? ['The date is in its name or first line.'] : [] };
}

/** @param {any} note @param {string} text @param {{ hubs: any[], conv: any }} scope @returns {any} add + why */
function getSortLabelFor(note, text, scope) {
  const { hubs, conv } = scope;
  const add = {};
  const why = [];
  const typed = getSortTypeIsFree(note.fm) ? getSortType(note, text, conv) : null;
  if (typed) {
    add.type = typed.type;
    why.push(typed.why);
  }
  const when = getSortWhenLines(note, text, { conv, typedAs: typed ? typed.type : undefined });
  Object.assign(add, when.add);
  const isProjectFilled = isFilled(note.fm[conv.meeting.projectField]);
  const project = isProjectFilled ? null : getSortProject(text, hubs, { conv, ownPath: note.path });
  if (project) {
    add.project = `[[${project}]]`;
    why.push(`It names ${project}.`);
  }
  why.push(...when.why);
  return Object.keys(add).length ? { add, why: why.join(' ') } : null;
}

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobSortLabel = {
  id: 'sort-label',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['sort-proposal'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 60,
  caps: ['notes-read'],
  reads: (note, conv) => getSortIsOpen(note, conv) || isHub(note, conv),
  apply: applySortProposal,
  async run(ctx) {
    const hubs = ctx.notes.filter((note) => isHub(note, ctx.conv));
    const open = ctx.notes
      .filter((note) => getSortIsOpen(note, ctx.conv))
      .sort((first, second) => second.mtime - first.mtime);
    const found = [];
    for (const note of open) {
      const text = await ctx.read(note.path);
      const label = getSortLabelFor(note, text, { hubs, conv: ctx.conv });
      if (!label) continue;
      found.push(
        makeLoomFinding(loomJobSortLabel, {
          kind: 'sort-proposal',
          subject: note.path,
          note,
          text,
          data: label,
          now: ctx.now
        })
      );
      if (found.length >= loomJobSortLabel.cap) break;
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobSortLabel, getSortLabelFor };
