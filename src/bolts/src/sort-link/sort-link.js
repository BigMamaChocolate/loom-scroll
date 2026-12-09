// caps: notes-read
// Bolts (rules) job `sort-link` (kind sort-proposal; subject: the note path): the project and the people a note names
// by exact name or alias. data: { add: { project?, people? }, why }.
// project: one hub; two hubs named = no proposal (the same rule as sort-label). people: every person note named; a name
// two person notes answer to (a shared alias) proposes neither. A project or person the note already has is not
// proposed again. Accept goes through applySortProposal: `project: [[<hub>]]` or an addition to the note's `people:`
// list. The hub or person note is never written.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { applySortProposal } = require('../sort-apply/sort-apply.js');
const {
  getSortBody,
  getSortIsOpen,
  getSortNamesOf,
  getSortProject,
  hasSortWord
} = require('../sort-rules/sort-rules.js');

const isFilled = (value) =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && String(value).trim() !== '';

/** @param {any} note @param {any} conv */
const isHubOrPerson = (note, conv) =>
  !!note.fm && (note.fm.type === conv.project.type || note.fm.type === conv.person.type);

/** @param {any} value @returns {string[]} the names inside a front matter value (links or plain), lower case */
function getLinkedNames(value) {
  const listed = Array.isArray(value) ? value : value ? [value] : [];
  return listed.map((one) =>
    String(one)
      .replace(/^[[\s"']+|[\]\s"']+$/g, '')
      .replace(/\|.*$/, '')
      .toLowerCase()
  );
}

/** @param {any[]} persons @returns {Map<string, number>} how many person notes answer to each name (lower case) */
function getNameOwners(persons) {
  const owners = new Map();
  for (const person of persons)
    for (const name of new Set(getSortNamesOf(person).map((each) => each.toLowerCase())))
      owners.set(name, (owners.get(name) || 0) + 1);
  return owners;
}

/** @param {string} body @param {any[]} persons @returns {any[]} person notes named by a name only they answer to */
function getSortPeople(body, persons) {
  const owners = getNameOwners(persons);
  const matched = Array.from(owners.keys()).filter((name) => hasSortWord(body, name));
  // (a name inside a longer matched name, "Ann" in "Ann Lee", is the longer person's)
  const isShadowed = (name) => matched.some((other) => other !== name && hasSortWord(other, name));
  return persons.filter((person) =>
    getSortNamesOf(person).some((name) => {
      const lower = name.toLowerCase();
      return owners.get(lower) === 1 && matched.includes(lower) && !isShadowed(lower);
    })
  );
}

/** @param {any} note @param {string} text @param {{ hubs: any[], persons: any[], conv: any }} scope */
function getSortLinkFor(note, text, scope) {
  const { hubs, persons, conv } = scope;
  const add = {};
  const why = [];
  const project = isFilled(note.fm[conv.meeting.projectField])
    ? null
    : getSortProject(text, hubs, { conv, ownPath: note.path });
  if (project) {
    add.project = `[[${project}]]`;
    why.push(`It names ${project}.`);
  }
  const have = getLinkedNames(note.fm[conv.person.linkField]);
  const named = getSortPeople(getSortBody(text), persons).filter(
    (person) => person.path !== note.path && !getSortNamesOf(person).some((name) => have.includes(name.toLowerCase()))
  );
  if (named.length) {
    add.people = named.map((person) => `[[${person.basename}]]`);
    why.push(...named.map((person) => `It names ${person.basename}.`));
  }
  return Object.keys(add).length ? { add, why: why.join(' ') } : null;
}

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobSortLink = {
  id: 'sort-link',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['sort-proposal'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 60,
  caps: ['notes-read'],
  reads: (note, conv) => getSortIsOpen(note, conv) || isHubOrPerson(note, conv),
  apply: applySortProposal,
  async run(ctx) {
    const hubs = ctx.notes.filter((note) => note.fm && note.fm.type === ctx.conv.project.type);
    const persons = ctx.notes.filter((note) => note.fm && note.fm.type === ctx.conv.person.type);
    const open = ctx.notes
      .filter((note) => getSortIsOpen(note, ctx.conv))
      .sort((first, second) => second.mtime - first.mtime);
    const found = [];
    for (const note of open) {
      const text = await ctx.read(note.path);
      const link = getSortLinkFor(note, text, { hubs, persons, conv: ctx.conv });
      if (!link) continue;
      found.push(
        makeLoomFinding(loomJobSortLink, {
          kind: 'sort-proposal',
          subject: note.path,
          note,
          text,
          data: link,
          now: ctx.now
        })
      );
      if (found.length >= loomJobSortLink.cap) break;
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobSortLink, getSortLinkFor, getSortPeople };
