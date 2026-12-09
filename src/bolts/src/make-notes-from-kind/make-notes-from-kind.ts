// caps: none
// Bolts (pure): what a screenshot of a kind that names a real thing becomes. Text in, notes out: nothing is read or
// written here (file-screenshot-notes writes them on File it, apply-screenshot-card-action on Keep).
//   event   -> Events\YYYY-MM-DD <title>.md   type: event, date: (the first date in the text, else the day it was
//              taken), time: (the first time in the text, none if there is none), source: the screenshot; the text's
//              list lines are "- [ ]" lines; an empty "## Recap" last. Home reads it as an event (type + date).
//   person  -> People\<Name>.md   type: person, aliases: [], "## Mentions" with a dated line linking the screenshot. A
//              person who already has a note (title or alias as a whole word, any case, either way round) is updated:
//              the dated line is added to their Mentions. Two or more matches are ambiguous: nothing is made until the
//              caller says which (request.pick); the matches are returned so a window can offer them.
//   project -> Projects\<title>.md   type: project, status: active, source: the screenshot.
//   to-do   -> Tasks\<line>.md, one per line   type: task, source: the screenshot; the line is the text.
// Any other kind makes nothing. The screenshot stays where it is as the source (the caller keeps it).
// getKindNotes({ kind, body, taken, source, name?, pick?, people? }) ->
//   { creates, edits, matches, updated, isAmbiguous }
//   taken = the screenshot's stamp (20261104-100000) or ISO time; source = its vault path; name = the title or name the
//   user typed (the guess when blank); people = the existing person notes [{ path, basename, aliases, text }].
//   creates = [{ folder, stem, text }] (the caller finds a free file name); edits = [{ path, before, after, line }]
//   (an existing person note with the Mentions line added); matches = [{ path, name }]; updated = the existing notes
//   that now carry this screenshot.
// getTitleGuess(kind, body) -> the rules' guess at the title or name (the first line; for a person the first line that
//   looks like a name), a file-name-safe text of at most 60 characters
// getFirstDate(body, taken) -> 'YYYY-MM-DD' or ''; getFirstTime(body) -> 'HH:MM' or ''
// getPeopleMatching(name, people) -> [{ path, name }]; getPersonNote(path, text) -> a people entry from a note's text;
//   getPersonEntries(notes, conv?) -> the people entries (no text) of a note list, for a job that has the notes' front
//   matter
// getMentionAdded(text, line) / getMentionRemoved(text, line) -> the note text with the Mentions line added / taken
//   back
const { loomJobPeople } = require('../people/people.js');
const { getFolderNames } = require('../folder-names/folder-names.ts');

const KIND_NOTE_KINDS = ['event', 'person', 'project', 'to-do'];
const NOTE_FOLDERS: Record<string, string> = {
  event: 'Events',
  person: 'People',
  project: 'Projects',
  'to-do': 'Tasks'
};
const KIND_LABELS: Record<string, string> = { event: 'Event', person: 'Person', project: 'Project' };
const TITLE_LIMIT = 60;
const PAD_WIDTH = 2;
const FILE_NAME_UNSAFE = /[\\/:*?"<>|#^[\]]/g;
const LIST_MARK = /^\s*(?:[-*•·–]\s+(?:\[[ xX]\]\s*)?|\d+[.)]\s+|\[[ xX]\]\s+|[☐☑✓]\s*)/;
const NAME_LINE = /^\p{Lu}[\p{L}'’.-]*(?:\s+\p{Lu}[\p{L}'’.-]*){1,3}$/u;
const TAKEN_PARTS = /^(\d{4})-?(\d{2})-?(\d{2})(?:[T-](\d{2}):?(\d{2}))?/;
const PEOPLE_CONV = { person: { type: 'person', aliasesField: 'aliases' } };
const MENTIONS_HEADING = /^##\s+Mentions\s*$/i;
const ANY_HEADING = /^#{1,6}\s/;

// ---------- dates and times ----------
const MONTH_WORDS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_PATTERN = [
  'jan(?:uary)?',
  'feb(?:ruary)?',
  'mar(?:ch)?',
  'apr(?:il)?',
  'may',
  'june?',
  'july?',
  'aug(?:ust)?',
  'sep(?:t(?:ember)?)?',
  'oct(?:ober)?',
  'nov(?:ember)?',
  'dec(?:ember)?'
].join('|');
const ORDINAL = '(?:st|nd|rd|th)?';
const YEAR_TAIL = '(?:,?\\s+(\\d{4})(?!\\d))?';
const ISO_DATE = /(\d{4})-(\d{2})-(\d{2})(?!\d)/g;
const NUMERIC_DATE = /(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})(?!\d)/g;
const DAY_MONTH = new RegExp(
  `(\\d{1,2})${ORDINAL}\\s+(?:of\\s+)?(${MONTH_PATTERN})(?![\\p{L}])\\.?${YEAR_TAIL}`,
  'giu'
);
const MONTH_DAY = new RegExp(`(${MONTH_PATTERN})(?![\\p{L}])\\.?\\s+(\\d{1,2})${ORDINAL}(?![\\d:])${YEAR_TAIL}`, 'giu');
const CLOCK_24 = /(\d{1,2}):(\d{2})(?![\d:])(?:\s*(am|pm)\b)?/gi;
const CLOCK_12 = /(\d{1,2})\s*(am|pm)\b/gi;
// what may not stand just before each pattern (checked on the one or two characters before a match)
const AFTER_DIGIT_OR_DASH = /[\d-]$/;
const AFTER_DIGIT_DOT_SLASH = /[\d./]$/;
const AFTER_DIGIT_OR_LETTER = /[\d\p{L}]$/u;
const AFTER_LETTER = /\p{L}$/u;
const AFTER_DIGIT_COLON_DOT = /[\d:.]$/;
// characters before a match that the boundary checks need (two, so a letter outside the basic range still counts)
const LOOK_BACK = 2;
const MONTHS_IN_YEAR = 12;
const HALF_DAY = 12;
const MAX_HOUR = 23;
const MAX_MINUTE = 59;
const CENTURY = 2000;
const TWO_DIGITS = 100;
const RECENT_DAYS = 30;
const DAY_MS = 86400000;

interface TakenParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  dayText: string;
}
interface PersonEntry {
  path: string;
  basename: string;
  aliases: string[];
  text: string;
}
interface KindRequest {
  kind?: string;
  body?: string;
  taken?: string;
  source?: string;
  name?: string;
  pick?: string;
  people?: PersonEntry[];
  folders?: Record<string, unknown>; // the vault folder names (settings); none = today's names
}
interface NewNote {
  folder: string;
  stem: string;
  text: string;
}
interface Edit {
  path: string;
  before: string;
  after: string;
  line: string;
}
interface Match {
  path: string;
  name: string;
}
/** What people.js peopleOf gives back for each person: the note and the names that belong to that person alone. */
interface PeopleEntry {
  note: { path: string; basename: string };
  names: string[];
}
interface KindNotes {
  creates: NewNote[];
  edits: Edit[];
  matches: Match[];
  updated: string[];
  isAmbiguous: boolean;
}
interface Context {
  kind: string;
  body: string;
  lines: string[];
  taken: TakenParts;
  link: string;
  name: string;
  people: PersonEntry[];
  pick: string;
  noteFolders: Record<string, string>; // kind -> the folder its notes go to
}

const getPadded = (value: number): string => String(value).padStart(PAD_WIDTH, '0');

function getTakenParts(taken: string | undefined): TakenParts {
  const [, year = '', month = '', day = '', hour = '', minute = ''] = TAKEN_PARTS.exec(String(taken || '')) || [];
  return { year, month, day, hour, minute, dayText: year ? `${year}-${month}-${day}` : '' };
}

/** 'YYYY-MM-DD' when that day is on the calendar, else ''. */
function getIsoOf(year: number, month: number, day: number): string {
  const probe = new Date(Date.UTC(year, month - 1, day));
  const isReal = probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
  return isReal ? `${year}-${getPadded(month)}-${getPadded(day)}` : '';
}

/** A date written without a year is the next one on or after about a month before the day the shot was taken. */
function getYearFor(date: { month: number; day: number }, taken: TakenParts): number {
  const takenYear = Number(taken.year);
  const takenTime = Date.UTC(takenYear, Number(taken.month) - 1, Number(taken.day));
  const candidate = Date.UTC(takenYear, date.month - 1, date.day);
  return candidate < takenTime - RECENT_DAYS * DAY_MS ? takenYear + 1 : takenYear;
}

function getTextDate(words: { day: string; month: string; year?: string }, taken: TakenParts): string {
  const month = MONTH_WORDS.indexOf(words.month.slice(0, MONTH_WORDS[0].length).toLowerCase()) + 1;
  const day = Number(words.day);
  if (!month || !taken.year) return words.year ? getIsoOf(Number(words.year), month, day) : '';
  return getIsoOf(words.year ? Number(words.year) : getYearFor({ month, day }, taken), month, day);
}

/** Numbers are day first (the UK way) unless the first is over 12 (a day) or the second is (a day, month first). */
function getNumericDate(match: RegExpMatchArray): string {
  const [first, second] = [Number(match[1]), Number(match[2])];
  const year = Number(match[3]) < TWO_DIGITS ? CENTURY + Number(match[3]) : Number(match[3]);
  const isMonthFirst = first <= MONTHS_IN_YEAR && second > MONTHS_IN_YEAR;
  return isMonthFirst ? getIsoOf(year, first, second) : getIsoOf(year, second, first);
}

/** Every match of the pattern except those right after a character the "before" pattern names. */
function getMatchesNotAfter(text: string, pattern: RegExp, before: RegExp): RegExpExecArray[] {
  const scan = new RegExp(pattern.source, pattern.flags);
  const found: RegExpExecArray[] = [];
  let match = scan.exec(text);
  while (match) {
    const isAfterBefore = before.test(text.slice(Math.max(0, match.index - LOOK_BACK), match.index));
    if (isAfterBefore) scan.lastIndex = match.index + 1;
    else found.push(match);
    match = scan.exec(text);
  }
  return found;
}

function getDateCandidates(body: string, taken: TakenParts): { index: number; iso: string }[] {
  const found: { index: number; iso: string }[] = [];
  for (const match of getMatchesNotAfter(body, ISO_DATE, AFTER_DIGIT_OR_DASH))
    found.push({ index: match.index, iso: getIsoOf(Number(match[1]), Number(match[2]), Number(match[3])) });
  for (const match of getMatchesNotAfter(body, DAY_MONTH, AFTER_DIGIT_OR_LETTER))
    found.push({ index: match.index, iso: getTextDate({ day: match[1], month: match[2], year: match[3] }, taken) });
  for (const match of getMatchesNotAfter(body, MONTH_DAY, AFTER_LETTER))
    found.push({ index: match.index, iso: getTextDate({ month: match[1], day: match[2], year: match[3] }, taken) });
  for (const match of getMatchesNotAfter(body, NUMERIC_DATE, AFTER_DIGIT_DOT_SLASH))
    found.push({ index: match.index, iso: getNumericDate(match) });
  return found.filter((each) => each.iso).sort((first, second) => first.index - second.index);
}

function getFirstDate(body: string, taken: string): string {
  const [first] = getDateCandidates(String(body || ''), getTakenParts(taken));
  return first ? first.iso : '';
}

function toClock(time: { hour: number; minute: number; meridiem: string }): string {
  const { hour, minute, meridiem } = time;
  const isTwelveHour = meridiem !== '';
  const isHourOk = isTwelveHour ? hour >= 1 && hour <= HALF_DAY : hour <= MAX_HOUR;
  if (!isHourOk || minute > MAX_MINUTE) return '';
  const afternoon = meridiem.toLowerCase() === 'pm' ? HALF_DAY : 0;
  return `${getPadded(isTwelveHour ? (hour % HALF_DAY) + afternoon : hour)}:${getPadded(minute)}`;
}

function getFirstTime(body: string): string {
  const text = String(body || '');
  const found: { index: number; clock: string }[] = [];
  for (const match of getMatchesNotAfter(text, CLOCK_24, AFTER_DIGIT_COLON_DOT)) {
    const time = { hour: Number(match[1]), minute: Number(match[2]), meridiem: match[3] || '' };
    found.push({ index: match.index, clock: toClock(time) });
  }
  for (const match of getMatchesNotAfter(text, CLOCK_12, AFTER_DIGIT_COLON_DOT)) {
    const time = { hour: Number(match[1]), minute: 0, meridiem: match[2] };
    found.push({ index: match.index, clock: toClock(time) });
  }
  const [first] = found.filter((each) => each.clock).sort((one, other) => one.index - other.index);
  return first ? first.clock : '';
}

// ---------- text and titles ----------
const getTextLines = (body: string | undefined): string[] =>
  String(body || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');

function getListText(line: string): { isList: boolean; text: string } {
  const isMarked = LIST_MARK.test(line);
  return { isList: isMarked, text: isMarked ? line.replace(LIST_MARK, '').trim() : line.trim() };
}

function toFileName(text: string | undefined): string {
  const cleaned = String(text || '')
    .replace(FILE_NAME_UNSAFE, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, TITLE_LIMIT).trim();
}

function getTitleGuess(kind: string | undefined, body: string | undefined): string {
  const texts = getTextLines(body).map((line) => getListText(line).text);
  const named = kind === 'person' ? texts.find((text) => NAME_LINE.test(text)) : undefined;
  return toFileName(named || texts[0] || '');
}

function getFallbackTitle(kind: string, taken: TakenParts): string {
  const label = KIND_LABELS[kind] || kind;
  return taken.hour ? `${label} ${taken.hour}-${taken.minute}` : label;
}

// ---------- people ----------
function toWholeWordMatcher(names: string[]): RegExp {
  return new RegExp(loomJobPeople.nameMatcher(names).source, 'iu');
}

function getIsMatch(typed: string, names: string[]): boolean {
  if (toWholeWordMatcher(names).test(typed)) return true;
  const typedMatcher = toWholeWordMatcher([typed]);
  return names.some((own) => typedMatcher.test(own));
}

function getPeopleMatching(name: string, people: PersonEntry[]): Match[] {
  const typed = String(name || '').trim();
  if (!typed || !people || !people.length) return [];
  const notes = people.map((person) => ({
    path: person.path,
    basename: person.basename,
    fm: { type: 'person', aliases: person.aliases }
  }));
  const entries: PeopleEntry[] = loomJobPeople.peopleOf(notes, PEOPLE_CONV);
  return entries
    .filter((entry) => entry.names.length && getIsMatch(typed, entry.names))
    .map((entry) => ({ path: entry.note.path, name: entry.note.basename }));
}

/** The people entries (without their text) of a note list: every note typed as a person, with its aliases. */
function getPersonEntries(notes: any[], conv?: any): PersonEntry[] {
  const person = (conv && conv.person) || PEOPLE_CONV.person;
  return notes
    .filter((note) => String((note.fm && note.fm.type) || '').toLowerCase() === person.type)
    .map((note) => ({
      path: note.path,
      basename: note.basename,
      aliases: loomJobPeople.aliasesOf(note.fm[person.aliasesField]),
      text: ''
    }));
}

function getFrontmatterLines(text: string): string[] {
  const lines = String(text || '').split(/\r?\n/);
  if (lines[0] !== '---') return [];
  const end = lines.indexOf('---', 1);
  return end < 0 ? [] : lines.slice(1, end);
}

function getAliasesOf(text: string): string[] {
  const lines = getFrontmatterLines(text);
  const start = lines.findIndex((line) => /^aliases\s*:/i.test(line));
  if (start < 0) return [];
  const inline = lines[start].replace(/^aliases\s*:/i, '').trim();
  if (inline) return loomJobPeople.aliasesOf(inline);
  const items: string[] = [];
  for (let next = start + 1; next < lines.length && /^\s*-\s+/.test(lines[next]); next++)
    items.push(lines[next].replace(/^\s*-\s+/, ''));
  return loomJobPeople.aliasesOf(items);
}

function getPersonNote(path: string, text: string): PersonEntry {
  const basename = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, '');
  return { path, basename, aliases: getAliasesOf(text), text: String(text || '') };
}

// ---------- the Mentions section ----------
function getMentionAdded(text: string, line: string): string {
  const source = String(text || '');
  const lines = source.split('\n');
  if (lines.some((each) => each.trim() === line.trim())) return source;
  const start = lines.findIndex((each) => MENTIONS_HEADING.test(each));
  if (start < 0) return `${source}${source.endsWith('\n') || !source ? '' : '\n'}\n## Mentions\n${line}\n`;
  let end = start + 1;
  while (end < lines.length && !ANY_HEADING.test(lines[end])) end++;
  let last = end - 1;
  while (last > start && lines[last].trim() === '') last--;
  lines.splice(last + 1, 0, line);
  return lines.join('\n');
}

/** An empty Mentions section (just the heading, and the blank line before it) goes with the line it held. */
function getEmptyMentionsDropped(lines: string[]): string[] {
  const start = lines.findIndex((each) => MENTIONS_HEADING.test(each));
  if (start < 0) return lines;
  let end = start + 1;
  while (end < lines.length && !ANY_HEADING.test(lines[end])) end++;
  const isEmpty = lines.slice(start + 1, end).every((each) => each.trim() === '');
  if (!isEmpty) return lines;
  const dropFrom = start > 0 && lines[start - 1].trim() === '' ? start - 1 : start;
  const isLastEnd = end >= lines.length && lines[lines.length - 1] === '';
  return [...lines.slice(0, dropFrom), ...(isLastEnd ? [''] : lines.slice(end))];
}

function getMentionRemoved(text: string, line: string): string {
  const lines = String(text || '').split('\n');
  const position = lines.findIndex((each) => each.trim() === line.trim());
  if (position < 0) return text;
  lines.splice(position, 1);
  return getEmptyMentionsDropped(lines).join('\n');
}

// ---------- the notes ----------
const NOTHING = (): KindNotes => ({ creates: [], edits: [], matches: [], updated: [], isAmbiguous: false });

/** The folder each kind's notes go to: today's names (NOTE_FOLDERS) unless the settings name others. */
function getNoteFolders(folders: KindRequest['folders']): Record<string, string> {
  const names = getFolderNames(folders);
  return { event: names.events, person: names.people, project: names.projects, 'to-do': names.tasks };
}

function getContext(request: KindRequest): Context {
  const source = String(request.source || '').replace(/\.md$/i, '');
  return {
    kind: String(request.kind || ''),
    body: String(request.body || ''),
    lines: getTextLines(request.body),
    taken: getTakenParts(request.taken),
    link: `[[${source}]]`,
    name: String(request.name || '').trim() || getTitleGuess(request.kind, request.body),
    people: request.people || [],
    pick: request.pick || '',
    noteFolders: getNoteFolders(request.folders)
  };
}

const getTitleOf = (context: Context): string =>
  toFileName(context.name) || getFallbackTitle(context.kind, context.taken);

/** The text's lines without the first one when that line is the title. */
function getLinesBelow(context: Context, title: string): string[] {
  const [first, ...rest] = context.lines;
  const isTitle = first !== undefined && toFileName(getListText(first).text).toLowerCase() === title.toLowerCase();
  return isTitle ? rest : context.lines;
}

function makeEventNotes(context: Context): KindNotes {
  const title = getTitleOf(context);
  const date = getFirstDate(context.body, context.taken.dayText) || context.taken.dayText;
  const time = getFirstTime(context.body);
  const lines = getLinesBelow(context, title).map((line) => {
    const { isList, text } = getListText(line);
    return isList ? `- [ ] ${text}` : line;
  });
  const head = ['---', 'type: event'];
  if (date) head.push(`date: ${date}`);
  if (time) head.push(`time: ${time}`);
  head.push(`source: "${context.link}"`, '---');
  const text = [...head, `# ${title}`, '', ...(lines.length ? [...lines, ''] : []), '## Recap', ''].join('\n');
  return {
    ...NOTHING(),
    creates: [{ folder: context.noteFolders.event, stem: date ? `${date} ${title}` : title, text }]
  };
}

function makeProjectNotes(context: Context): KindNotes {
  const title = getTitleOf(context);
  const lines = getLinesBelow(context, title);
  const head = ['---', 'type: project', 'status: active', `source: "${context.link}"`, '---'];
  const text = [...head, `# ${title}`, '', ...lines, ''].join('\n');
  return { ...NOTHING(), creates: [{ folder: context.noteFolders.project, stem: title, text }] };
}

function makeTaskNotes(context: Context): KindNotes {
  const seen = new Set<string>();
  const creates: NewNote[] = [];
  for (const line of context.lines) {
    const text = getListText(line).text;
    const stem = toFileName(text);
    if (!stem || seen.has(stem.toLowerCase())) continue;
    seen.add(stem.toLowerCase());
    const body = ['---', 'type: task', `source: "${context.link}"`, '---', text, ''].join('\n');
    creates.push({ folder: context.noteFolders['to-do'], stem, text: body });
  }
  return { ...NOTHING(), creates };
}

function makePersonNotes(context: Context): KindNotes {
  const name = getTitleOf(context);
  const matches = getPeopleMatching(name, context.people);
  const picked = matches.find((match) => match.path === context.pick);
  if (matches.length > 1 && !picked) return { ...NOTHING(), matches, isAmbiguous: true };
  const line = context.taken.dayText ? `- ${context.taken.dayText}: ${context.link}` : `- ${context.link}`;
  const target = picked || matches[0];
  const person = target ? context.people.find((each) => each.path === target.path) : undefined;
  if (!person) {
    const text = ['---', 'type: person', 'aliases: []', '---', `# ${name}`, '', '## Mentions', line, ''].join('\n');
    return { ...NOTHING(), creates: [{ folder: context.noteFolders.person, stem: name, text }] };
  }
  const after = getMentionAdded(person.text, line);
  const edits = after === person.text ? [] : [{ path: person.path, before: person.text, after, line }];
  return { ...NOTHING(), edits, matches, updated: [person.path] };
}

const MAKERS: Record<string, (context: Context) => KindNotes> = {
  event: makeEventNotes,
  person: makePersonNotes,
  project: makeProjectNotes,
  'to-do': makeTaskNotes
};

function getKindNotes(request: KindRequest): KindNotes {
  const make = MAKERS[String((request && request.kind) || '')];
  return make ? make(getContext(request)) : NOTHING();
}

if (typeof module !== 'undefined')
  module.exports = {
    KIND_NOTE_KINDS,
    NOTE_FOLDERS,
    toFileName,
    getKindNotes,
    getTitleGuess,
    getFirstDate,
    getFirstTime,
    getPeopleMatching,
    getPersonEntries,
    getPersonNote,
    getMentionAdded,
    getMentionRemoved
  };
