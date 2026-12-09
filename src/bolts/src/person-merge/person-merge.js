// caps: notes-read, local-model
// Bolts (model) job `person-merge` (kind person-merge; subject: "person path|name in the meeting"): a name in the
// attendees of a recent meeting (last 60 days) that is not on file but looks like a short form of someone who is
// ("Theo L." and Theo Lindqvist). Rules pick the lookalikes (same first name or initial, same surname or initial, and
// one of the two spelled out); the local model gives one short line, or says no. At most MAX_ASKS asks a run.
// data: person (path), name (the person's title), other (the name in the meeting), line, meeting (path). Always a
// labelled guess (guess: true). The mapper shows the line under the person card. No chat, or Ollama off: no finding.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { loomJobPeople } = require('../people/people.js');
const { getIsMeeting, getMeetDate, getIsoDate, DAY_MS } = require('../zones/zones.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { askLoomModel } = require('../model-ask/model-ask.js');

const MEETING_DAYS = 60;
const MAX_ASKS = 3;
const LINE_REACH = 160;

/** @param {string} name @returns {string[]} lowercase letter-only parts, so "Theo L." gives ['theo', 'l'] */
const getNameParts = (name) =>
  String(name || '')
    .toLowerCase()
    .match(/[a-z]+/g) || [];

/** @param {string} short @param {string} full @returns {boolean} one is the other, or its initial */
const getIsFormOf = (short, full) => full.startsWith(short) || short.startsWith(full);

/** @param {string} other a name from a meeting @param {string} title a person's note title @returns {boolean} */
function getLooksLike(other, title) {
  const [first, ...rest] = getNameParts(other);
  const [personFirst, ...personRest] = getNameParts(title);
  if (!first || !personFirst || !rest.length || !personRest.length) return false;
  const [last, personLast] = [rest[rest.length - 1], personRest[personRest.length - 1]];
  if (!getIsFormOf(first, personFirst) || !getIsFormOf(last, personLast)) return false;
  return first === personFirst || last === personLast;
}

/** @returns {{ name: string, meeting: any }[]} names in recent meetings' attendees, newest meeting first */
function getAttendeeNames(ctx) {
  const [from, today] = [getIsoDate(ctx.now - MEETING_DAYS * DAY_MS), getIsoDate(ctx.now)];
  return ctx.notes
    .filter((note) => getIsMeeting(note) && getMeetDate(note) >= from && getMeetDate(note) <= today)
    .sort((first, second) => getMeetDate(second).localeCompare(getMeetDate(first)))
    .flatMap((meeting) => loomJobPeople.aliasesOf(meeting.fm.attendees).map((name) => ({ name, meeting })));
}

/** @returns {Set<string>} every person's title and alias, lowercase */
function getKnownNames(people, ctx) {
  const names = people.flatMap((note) => [
    note.basename,
    ...loomJobPeople.aliasesOf(note.fm[ctx.conv.person.aliasesField])
  ]);
  return new Set(names.map((name) => name.toLowerCase()));
}

/** @returns {any[]} every person a name not on file looks like (a short name can fit more than one) */
const getLookalikes = (name, people, known) =>
  known.has(name.toLowerCase()) ? [] : people.filter((note) => getLooksLike(name, note.basename));

/**
 * @param {any} ctx
 * @param {any[]} people
 * @param {Set<string>} known
 * @returns {{ name: string, meeting: any, person: any }[]} one entry per lookalike of each unknown attendee
 */
const getCandidates = (ctx, people, known) =>
  getAttendeeNames(ctx).flatMap(({ name, meeting }) =>
    getLookalikes(name, people, known).map((person) => ({ name, meeting, person }))
  );

/** @returns {string} ' (role)' or '' */
function getRoleText(person, ctx) {
  const role = person.fm[ctx.conv.person.roleField];
  return role ? ` (${role})` : '';
}

/** @returns {string} the model's short line when it says the two are one person, else '' */
function getSameLine(reply) {
  if (reply.same !== true) return '';
  return String(reply.line || '')
    .trim()
    .slice(0, LINE_REACH);
}

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobPersonMerge = {
  id: 'person-merge',
  version: 1,
  by: 'model',
  fresh: 'daily',
  kinds: ['person-merge'],
  wakes: ['day-started', 'asked'],
  cap: 5,
  caps: ['notes-read', 'local-model'],
  reads: (note, conv) => loomJobPeople.reads(note, conv),
  async run(ctx) {
    if (!ctx.chat) return [];
    const people = ctx.notes.filter((note) => loomJobPeople.isPerson(note, ctx.conv));
    const known = getKnownNames(people, ctx);
    const found = [];
    const asked = new Set();
    for (const { name, meeting, person } of getCandidates(ctx, people, known)) {
      const key = person.path + '|' + name;
      if (asked.has(key)) continue;
      if (asked.size >= MAX_ASKS || found.length >= loomJobPersonMerge.cap) break;
      asked.add(key);
      const reply = await askLoomModel(ctx, 'person-merge', {
        meeting: meeting.basename,
        other: name,
        person: person.basename,
        role: getRoleText(person, ctx)
      });
      if (reply === null) break;
      const line = getSameLine(reply);
      if (!line) continue;
      const base = makeLoomFinding(loomJobPersonMerge, {
        kind: 'person-merge',
        subject: key,
        note: person,
        data: { person: person.path, name: person.basename, other: name, line, meeting: meeting.path },
        now: ctx.now
      });
      found.push({ ...base, by: 'model', guess: true });
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobPersonMerge };
