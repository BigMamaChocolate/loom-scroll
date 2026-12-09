// caps: notes-read
// Bolts (model) job `people` (kind person-mention; subject: "person path|meeting path|line text"): a `type: person`
// name or alias inside an open loop (meetings of the last 30 days) or a line of a recent meeting (last 14 days).
// data: person (path), name (note title), short (first alias, else first word of the title), role, where ('loop' |
// 'line'), line (plain text), meeting (path), date (the meeting's), index (the line's place among its kind).
// A name that two people share (an alias used twice) matches nobody; a person with no page gets no finding here.
// A person note no event mentions still gets one name-only finding (where 'note', no line, meeting or date, stamp = the
// note's mtime): it sorts after every mention, newest note first, so a person added by the "Add a person" button shows
// (as a name with the Open button) before any event names them. A note still called "New person" (or "New person 2")
// with nothing below its properties and headings is left out until it is renamed or filled.
// Newest meeting first, open loops before lines, then the note's own order. Sources: the meeting (hash of its text) and
// the person note (hash of its text: Home keeps the hash of every note it has read, and a finding that holds any
// other hash for a note it cites is hidden as stale).
// kit requires (dev/tools/to-modules.js)
// @ts-check
const {
  scanNote,
  getIsMeeting,
  getMeetDate,
  getIsoDate,
  getPlain,
  DAY_MS,
  RESURFACE_DAYS
} = require('../zones/zones.js');
const { getLoomNoteLines } = require('../note-lines/note-lines.js');
const noteText = /** @type {{ getBodyAfterFrontMatter: (text: string, style: string) => string }} */ (
  require('../note-text/note-text.ts')
);
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { loomHash } = require('../hash/hash.ts');
const LINE_DAYS = 14;
const LINE_SKIPPED = /^(#|>|!\[|---$|[-*]\s+\[[ xX]\])/;
// the name the "Add a person" button gives its note (a second one is "New person 2")
const NEW_PERSON = /^New person( \d+)?$/;
/** @param {string} text @returns {boolean} whether the note has a line of its own below its properties (headings do
 * not count) */
const getHasBody = (text) =>
  noteText
    .getBodyAfterFrontMatter(text, 'person')
    .split(/\r?\n/)
    .some((line) => line.trim() && !/^#{1,6}\s/.test(line.trim()));
/** @type {import('../contracts/contracts-types.ts').Job & Record<string, any>} */
const loomJobPeople = {
  id: 'people',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['person-mention'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted', 'day-started'],
  cap: 40,
  caps: ['notes-read'],
  isPerson: (note, conv) => String(note.fm.type || '').toLowerCase() === conv.person.type,
  reads: (note, conv) => loomJobPeople.isPerson(note, conv) || getIsMeeting(note),
  /** @param {any} value front matter `aliases`: a list, or one text such as "Ama" or "[Ama, A. O.]" */
  aliasesOf(value) {
    const items = Array.isArray(value)
      ? value
      : String(value || '')
          .replace(/^\[|\]$/g, '')
          .split(',');
    return items.map((item) => getPlain(item).replace(/^["']|["']$/g, '')).filter(Boolean);
  },
  /** @returns {{ note: object, names: string[], short: string }[]} people with the names that belong to them alone */
  peopleOf(notes, conv) {
    const people = notes
      .filter((note) => loomJobPeople.isPerson(note, conv))
      .map((note) => {
        const aliases = loomJobPeople.aliasesOf(note.fm[conv.person.aliasesField]);
        return { note, names: [note.basename, ...aliases], short: aliases[0] || note.basename.split(' ')[0] };
      });
    const owners = new Map();
    for (const person of people) for (const name of person.names) owners.set(name, (owners.get(name) || 0) + 1);
    return people.map((person) =>
      Object.assign(person, { names: person.names.filter((name) => owners.get(name) === 1) })
    );
  },
  /** @returns {RegExp} the name as a whole word, case as written */
  nameMatcher(names) {
    const escaped = names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    // (the name starts the text or follows a character that is no letter or digit)
    return new RegExp('(?:^|[^\\p{L}\\p{N}])(?:' + escaped.join('|') + ')(?![\\p{L}\\p{N}])', 'u');
  },
  /** @returns {{ where: string, line: string, index: number }[]} what a meeting offers to look through */
  linesOf(text, withLines) {
    const loops = scanNote(text).loops.map((loop, index) => ({ where: 'loop', line: loop.text, index }));
    if (!withLines) return loops;
    const trimmed = getLoomNoteLines(text).map((entry) => entry.text.trim());
    const kept = trimmed.filter((line) => line && !LINE_SKIPPED.test(line));
    const plain = kept.map((line, index) => ({ where: 'line', line: getPlain(line.replace(/^[-*]\s+/, '')), index }));
    return loops.concat(plain);
  },
  // (a name-only finding has no date, so it sorts after every mention; of those, the person changed last comes first)
  order: (first, second) =>
    second.data.date.localeCompare(first.data.date) ||
    (first.data.where === second.data.where ? 0 : first.data.where === 'loop' ? -1 : 1) ||
    first.data.index - second.data.index ||
    (second.data.stamp || 0) - (first.data.stamp || 0),
  /** @param {any} person @param {string} text
   * @returns {boolean} whether a person note is still the empty note the "Add a person" button made */
  isUntouched: (person, text) => NEW_PERSON.test(person.note.basename) && !getHasBody(text),
  /** @param {any} ctx @param {any[]} everyone @param {any[]} found
   * @returns {Promise<object[]>} a name-only finding for each person no event mentions (the person card shows the
   * name; a note still called "New person" with nothing typed is left out) */
  async nameOnly(ctx, everyone, found) {
    const mentioned = new Set(found.map((one) => one.data.person));
    const bare = [];
    for (const person of everyone.filter((each) => !mentioned.has(each.note.path))) {
      if (loomJobPeople.isUntouched(person, person.text)) continue;
      bare.push(loomJobPeople.nameOnlyFinding(ctx, person));
    }
    return bare;
  },
  /** @param {any} ctx @param {any} person */
  nameOnlyFinding(ctx, person) {
    const stamp = person.note.mtime || 0;
    return makeLoomFinding(loomJobPeople, {
      kind: 'person-mention',
      subject: person.note.path,
      note: person.note,
      text: person.text,
      data: {
        person: person.note.path,
        name: person.note.basename,
        short: person.short,
        role: String(person.note.fm[ctx.conv.person.roleField] || ''),
        where: 'note',
        line: '',
        meeting: '',
        date: '',
        index: 0,
        stamp
      },
      now: ctx.now
    });
  },
  async run(ctx) {
    /** @type {any[]} */
    const everyone = loomJobPeople.peopleOf(ctx.notes, ctx.conv);
    // (each person's text is read, so its source hash is the text's: a hash of path and mtime would look stale, and
    // hide the card, the moment the note had been read once)
    for (const person of everyone) person.text = String((await ctx.read(person.note.path)) || '');
    const found = await loomJobPeople.mentions(
      ctx,
      everyone.filter((person) => person.names.length)
    );
    return found.concat(await loomJobPeople.nameOnly(ctx, everyone, found)).sort(loomJobPeople.order);
  },
  /** @param {any} ctx @param {any[]} people @returns {Promise<any[]>} a finding for each place a name is used */
  async mentions(ctx, people) {
    if (!people.length) return [];
    const today = getIsoDate(ctx.now);
    const loopSince = getIsoDate(ctx.now - RESURFACE_DAYS * DAY_MS);
    const lineSince = getIsoDate(ctx.now - LINE_DAYS * DAY_MS);
    const matchers = people.map((person) => loomJobPeople.nameMatcher(person.names));
    const found = [];
    for (const meeting of ctx.notes.filter((note) => getIsMeeting(note))) {
      const date = getMeetDate(meeting);
      if (date > today || date < loopSince) continue;
      const text = await ctx.read(meeting.path);
      for (const entry of loomJobPeople.linesOf(text, date >= lineSince)) {
        people.forEach((person, position) => {
          if (!matchers[position].test(entry.line)) return;
          found.push(loomJobPeople.finding(ctx, { person, meeting, text, date }, entry));
        });
      }
    }
    return found.sort(loomJobPeople.order);
  },
  finding(ctx, source, entry) {
    const { person, meeting, text, date } = source;
    const found = makeLoomFinding(loomJobPeople, {
      kind: 'person-mention',
      subject: person.note.path + '|' + meeting.path + '|' + entry.line,
      note: meeting,
      text,
      data: {
        person: person.note.path,
        name: person.note.basename,
        short: person.short,
        role: String(person.note.fm[ctx.conv.person.roleField] || ''),
        where: entry.where,
        line: entry.line,
        meeting: meeting.path,
        date,
        index: entry.index
      },
      quotes: [{ text: entry.line, path: meeting.path }],
      now: ctx.now
    });
    const personMtime = person.note.mtime || 0;
    found.sources.push({
      path: person.note.path,
      hash: loomHash(person.text),
      mtime: personMtime
    });
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobPeople };
