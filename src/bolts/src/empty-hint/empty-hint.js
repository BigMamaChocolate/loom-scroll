// caps: none
// Empty-card hints: the one calm line an empty Home card shows (instead of "Nothing today"), the button a few of them
// carry, and the new note that button makes. Words are the approved mock's (design-pack/intake/empty-card-hint.html,
// user 2026-11-08; Capture also gets the event button). No counts and no "you have not". Pure functions (tested in
// Node: test/empty-hint/empty-hint.test.js); the shuttle does the file work.
// getEmptyHint(label, why?): `why` = 'model-down' (the shuttle says the model behind the card cannot be reached) swaps
// the card's line for one that says Ollama is not running, and where; 'cloud-down' (an Anthropic or Other AI cannot be
// reached) swaps it for one that does not name Ollama. Any other `why` keeps the usual words, plus `sample` (the
// made-up example) on the cards that have one.

const { getFolderNames } = require('../folder-names/folder-names.ts');

const FROM_EVENTS = 'Fills from your events.';

const EVENT_BUTTON = { label: 'Add an event', kind: 'event' };
// Capture shows the newest event that HAS HAPPENED (an event dated today with no time has not), so its button makes an
// event whose time has already passed
const PAST_EVENT_BUTTON = { label: 'Add an event', kind: 'event-past' };
const MODEL_DOWN = { line: 'Ollama is not running. This fills when it is.', button: null };
const CLOUD_DOWN = { line: 'The AI service cannot be reached. This fills when it can.', button: null };

// A card seat with no note shows a sample of its kind: a made-up example under the pill "Sample" (user, 2026-11-18;
// the text of Best guess and Contradictions is tag-cards.ts's). Nothing is written to the vault.
const SAMPLES = {
  'Next event': 'Dinner with Sam · Fri 7:00 PM',
  Person: 'Sam · from Dinner with Sam',
  'Next task': 'Renew library card',
  Projects: 'Garden refresh',
  Capture: 'Coffee with Sam · 9:00 AM',
  'Open loops': 'Ask Sam about the roadmap',
  Verbal: '"Start with the easy part."',
  'Still open?': 'Send Sam the photos',
  'Look back': 'A year ago: Coastal weekend trip'
};

// card label -> { line, button }; a label not here keeps today's words
const HINTS = {
  // (Next event and Best guess say no "Fills from" line: the user, 2026-11-24)
  'Next event': { line: '', button: EVENT_BUTTON },
  Person: { line: 'Fills from people in your events.', button: { label: 'Add a person', kind: 'person' } },
  'Next task': { line: 'Fills from your tasks.', button: { label: 'Add a task', kind: 'task' } },
  Projects: { line: 'Fills from your projects.', button: { label: 'Add a project', kind: 'project' } },
  Capture: { line: FROM_EVENTS, button: PAST_EVENT_BUTTON },
  'Open loops': { line: FROM_EVENTS, button: null },
  Verbal: { line: FROM_EVENTS, button: null },
  'Still open?': { line: FROM_EVENTS, button: null },
  'Best guess': { line: '', button: null },
  'Look back': { line: 'Fills from your events and projects.', button: null }
};

const TWO_DIGITS = 2;
const pad = (count) => String(count).padStart(TWO_DIGITS, '0');

const MINUTES_PER_HOUR = 60;
// (the minute before now, so the event has happened by the time Home reads it; never before 00:00)
const getPastClock = (moment) => {
  const minutes = Math.max(0, moment.getHours() * MINUTES_PER_HOUR + moment.getMinutes() - 1);
  return `${pad(Math.floor(minutes / MINUTES_PER_HOUR))}:${pad(minutes % MINUTES_PER_HOUR)}`;
};

// kind -> folder, the name of a note with no title yet, and its properties (and body). A taken name gets `joiner` and a
// number: "New person 2" (an event's name is a date, so it gets "-2" and stays a date at its start).
const NOTES = {
  event: {
    folder: 'Events',
    folderKey: 'events',
    joiner: '-',
    name: (day) => day,
    text: (day) => `---\ntype: event\ndate: ${day}\n---\n\n`
  },
  'event-past': {
    folder: 'Events',
    folderKey: 'events',
    joiner: '-',
    name: (day) => day,
    text: (day, moment) => `---\ntype: event\ndate: ${day}\ntime: ${getPastClock(moment)}\n---\n\n`
  },
  person: {
    folder: 'People',
    folderKey: 'people',
    name: () => 'New person',
    text: () => '---\ntype: person\naliases: []\n---\n\n## Mentions\n'
  },
  task: { folder: 'Tasks', folderKey: 'tasks', name: () => 'New task', text: () => '---\ntype: task\n---\n\n' },
  project: {
    folder: 'Projects',
    folderKey: 'projects',
    name: () => 'New project',
    text: () => '---\ntype: project\nstatus: active\n---\n\n'
  }
};

/** @param {string} label an empty card's label
 * @param {string} [why] 'model-down' or 'cloud-down' when the model cannot be reached
 * @returns {{ line: string, button: { label: string, kind: string } | null, sample?: string } | null} its hint, or
 * null (keep "Nothing today") */
function getEmptyHint(label, why) {
  if (!Object.prototype.hasOwnProperty.call(HINTS, label)) return null;
  if (why === 'model-down') return MODEL_DOWN;
  if (why === 'cloud-down') return CLOUD_DOWN;
  const hint = HINTS[label];
  // (the model-down and cloud-down lines above carry no sample: they keep working as they are)
  return Object.prototype.hasOwnProperty.call(SAMPLES, label) ? { ...hint, sample: SAMPLES[label] } : hint;
}

/** @param {string} kind event, event-past, person, task or project @param {Date} moment now
 * @param {(path: string) => boolean} isTaken whether a path already exists
 * @returns {{ path: string, text: string } | null} the new note (a taken name gets 2, 3 ...: "New person 2"; an event
 * "-2"), or null (bad kind) */
function getHintNote(kind, moment, isTaken) {
  return getHintNoteAt(kind, moment, { isTaken });
}

/** @param {string} kind @param {Date} moment now
 * @param {{ isTaken: (path: string) => boolean, folders?: any }} place isTaken = whether a path already exists;
 * folders = the folder-names table's names (the Events, People, Tasks and Projects folders; today's when missing)
 * @returns {{ path: string, text: string } | null} as getHintNote */
function getHintNoteAt(kind, moment, place) {
  const { isTaken, folders } = place;
  const note = Object.prototype.hasOwnProperty.call(NOTES, kind) ? NOTES[kind] : null;
  if (!note) return null;
  const day = `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
  const base = `${getFolderNames(folders)[note.folderKey]}/${note.name(day)}`;
  let path = `${base}.md`;
  const joiner = note.joiner || ' ';
  for (let count = 2; isTaken(path); count++) path = `${base}${joiner}${count}.md`;
  return { path, text: note.text(day, moment) };
}

if (typeof module !== 'undefined') module.exports = { getEmptyHint, getHintNote, getHintNoteAt };
