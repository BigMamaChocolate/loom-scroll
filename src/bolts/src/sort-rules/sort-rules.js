// caps: none
// Bolts (pure): the sorting rules the jobs `sort-classify` and `sort-label` share. No model, no writes.
// getSortIsOpen(note, conv) -> bool     a note nobody has sorted yet (a Tucker capture, Inbox, a folder or a dated name
//                                       inside Events/ or Meetings/, with no type); engine folders, Inbox/Raw, README
//                                       and notes with a type are not. A dated journal or daily note is no event.
// getSortTypeIsFree(frontMatter) -> bool    the type is empty or still the capture placeholder.
// getSortType(note, text, conv) -> { type, why } | null    folder, then dated name, then key words in the title line.
// getSortWhen(note, text) -> { date?, time? }    date from the file name or first line; time from the first line.
// getSortProject(text, hubs, { conv, ownPath? }) -> hub basename | null    exact name or alias; two hubs = null.
// getSortNamesOf(hub) -> [name]    the title and the aliases a note may be called by.
// hasSortWord(body, name) -> bool    the name stands as a whole word in the text (any case).
// getSortFence(text) -> { bom, whole, inner } | null    the front-matter block: empty ones and a BOM count, a later
//                                       --- line never ends it early; inner is '' for an empty block.
// getSortBody(text) -> the note without its front matter.
// kit requires (dev/tools/to-modules.js)
const SORT_PLACEHOLDER_TYPE = 'capture';
const NOON = 12;
const LAST_HOUR = 23;
const LAST_MINUTE = 59;
const CLOCK_DIGITS = 2;
const MEETING_WORDS = /\b(meeting|sync|stand-?up|catch-?up|retro|kick-?off|1:1|one-on-one|call with|agenda)\b/i;
const DECISION_WORDS = /\b(we decided|decision:|decided to|agreed to go with)\b/i;
const TITLE_REACH = 200;
const { getFolderNames, getFolderPattern } = require('../folder-names/folder-names.ts');
const MEETINGS_FOLDER = 'Meetings';

/** The note engine's raw box is never asked about (its name is the folder names' inboxRaw). */
const getRawBox = (conv) => getFolderPattern(getFolderNames(conv && conv.folders).inboxRaw);

/** A dated name only means an event inside these folders: the Events folder and Meetings (any letter case). */
function getDatedFolder(conv) {
  const events = getFolderNames(conv && conv.folders).events;
  return new RegExp('(^|/)(' + escapeSortWord(events) + '|' + MEETINGS_FOLDER + ')/', 'i');
}

const SORT_FENCE = /^(\uFEFF?)(---[ \t]*\r?\n(?:---[ \t]*(?=\r?\n|$)|([\s\S]*?)\r?\n---[ \t]*(?=\r?\n|$)))/;

/** @param {string} text @returns {{ bom: string, whole: string, inner: string } | null} */
function getSortFence(text) {
  const found = SORT_FENCE.exec(String(text || ''));
  return found ? { bom: found[1], whole: found[2], inner: found[3] || '' } : null;
}

/** @param {string} text */
function getSortBody(text) {
  const source = String(text || '');
  const fence = getSortFence(source);
  if (!fence) return source.replace(/^\uFEFF/, '');
  return source.slice(fence.bom.length + fence.whole.length).replace(/^\r?\n/, '');
}

/** @param {any} conv */
function getSortKnownTypes(conv) {
  return [conv.meeting.type, conv.project.type, conv.person.type, conv.learning.type, conv.decision.type];
}

/** @param {Record<string, any>} frontMatter */
function getSortTypeIsFree(frontMatter) {
  const typed = String((frontMatter && frontMatter.type) || '')
    .trim()
    .toLowerCase();
  return typed === '' || typed === SORT_PLACEHOLDER_TYPE;
}

/** @param {string} path @param {any} conv @returns {{ type: string, why: string } | null} */
function getSortFolderType(path, conv) {
  const hints = conv.sorting;
  if (hints.meetingFolder.test(path)) return { type: conv.meeting.type, why: 'Filed in Meetings.' };
  if (hints.projectFolder.test(path)) return { type: conv.project.type, why: 'Filed in Projects.' };
  if (hints.personFolder.test(path)) return { type: conv.person.type, why: 'Filed in People.' };
  if (conv.learning.folder.test(path)) return { type: conv.learning.type, why: 'Filed in Learning.' };
  if (conv.decision.folder.test(path)) return { type: conv.decision.type, why: 'Filed in Decisions.' };
  return null;
}

/** @param {any} note @param {any} conv @returns {boolean} a dated name counts only inside the events folder (Events in
 * Personal, Meetings in Work): a journal or daily note is not an event */
function getSortIsDated(note, conv) {
  return conv.sorting.datedName.test(note.basename) && getDatedFolder(conv).test(note.path);
}

/** @param {any} note @param {any} conv */
function getSortIsOpen(note, conv) {
  const hints = conv.sorting;
  if (hints.engineFolders.test(note.path) || conv.skippedNames.test(note.basename)) return false;
  if (getRawBox(conv).test(note.path)) return false;
  if (!getSortTypeIsFree(note.fm)) return false;
  const meta = note.fm || {};
  const isTucker = meta.from === 'tucker' || meta.source === 'tucker';
  const isInbox = getFolderPattern(getFolderNames(conv.folders).parkInbox).test(note.path);

  return isTucker || isInbox || !!getSortFolderType(note.path, conv) || getSortIsDated(note, conv);
}

/** @param {any} note @param {string} text @param {any} conv @returns {{ type: string, why: string } | null} */
function getSortType(note, text, conv) {
  const byFolder = getSortFolderType(note.path, conv);
  if (byFolder) return byFolder;
  if (getSortIsDated(note, conv)) return { type: conv.meeting.type, why: 'Its name starts with a date.' };
  const head = getSortBody(text).slice(0, TITLE_REACH);
  if (MEETING_WORDS.test(head)) return { type: conv.meeting.type, why: 'It reads like an event.' };
  if (DECISION_WORDS.test(head)) return { type: conv.decision.type, why: 'It records a decision.' };
  return null;
}

/** @param {number} hour @param {string} [meridiem] */
function getSortHour24(hour, meridiem) {
  const isPm = /pm/i.test(meridiem || '');
  const isAm = /am/i.test(meridiem || '');
  if (isPm && hour < NOON) return hour + NOON;
  if (isAm && hour === NOON) return 0;
  return hour;
}

/** @param {string} line @returns {string | undefined} */
function getSortTimeOf(line) {
  const clock = /\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/i.exec(line);
  const hourOnly = /\b(\d{1,2})\s*(am|pm)\b/i.exec(line);
  const parts = clock ? [clock[1], clock[2], clock[3]] : hourOnly ? [hourOnly[1], '00', hourOnly[2]] : null;
  if (!parts) return undefined;
  const hour = getSortHour24(Number(parts[0]), parts[2]);
  if (hour > LAST_HOUR || Number(parts[1]) > LAST_MINUTE) return undefined;
  return String(hour).padStart(CLOCK_DIGITS, '0') + ':' + parts[1];
}

/** @param {any} note @param {string} text @returns {{ date?: string, time?: string }} */
function getSortWhen(note, text) {
  const lines = getSortBody(text).split(/\r?\n/);
  // (a callout box such as a warning banner is not what the note says first)
  const firstLine = lines.find((line) => line.trim() !== '' && !/^>\s*\[!/.test(line)) || '';
  const named = /^(\d{4}-\d{2}-\d{2})/.exec(note.basename);
  const written = /(\d{4}-\d{2}-\d{2})/.exec(firstLine);
  const found = {};
  if (named || written) found.date = (named || written)[1];
  const time = getSortTimeOf(firstLine);
  if (time) found.time = time;
  return found;
}

/** @param {string} word */
const escapeSortWord = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** @param {any} hub @returns {string[]} the names a note may be called: its title and its aliases */
function getSortNamesOf(hub) {
  const aliases = hub.fm && hub.fm.aliases;
  const listed = Array.isArray(aliases) ? aliases : aliases ? [aliases] : [];
  return [hub.basename, ...listed].map((one) => String(one).trim()).filter(Boolean);
}

/** @param {string} body @param {string} name */
function hasSortWord(body, name) {
  const edge = '(^|[^\\p{L}\\p{N}])';
  const end = '($|[^\\p{L}\\p{N}])';
  return new RegExp(edge + escapeSortWord(name) + end, 'iu').test(body);
}

/** @param {string} text @param {any[]} hubs @param {{ conv: any, ownPath?: string }} scope */
function getSortProject(text, hubs, scope) {
  const { conv, ownPath } = scope;
  const body = getSortBody(text);
  const matched = hubs
    .filter((hub) => hub.fm && hub.fm.type === conv.project.type && hub.path !== ownPath)
    .filter((hub) => getSortNamesOf(hub).some((name) => hasSortWord(body, name)));
  return matched.length === 1 ? matched[0].basename : null;
}

if (typeof module !== 'undefined')
  module.exports = {
    SORT_PLACEHOLDER_TYPE,
    getSortBody,
    getSortFence,
    getSortKnownTypes,
    getSortIsOpen,
    getSortNamesOf,
    getSortProject,
    getSortType,
    getSortTypeIsFree,
    getSortWhen,
    hasSortWord
  };
