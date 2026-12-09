// caps: none
/*
 * Home logic, no Obsidian in it (tested in Node: test/home.test.js).
 *  - whGuess: what Enter will do for a line (kit shellClassify, which knows `find`).
 *  - whNextMode: Tab cycles Find, Ask, Capture.
 *  - whFind: title and alias match, then full text (kit shellFindSearch).
 *  - whPark / whUnpark: the capture bridge to Tucker's hub inbox (or Inbox\), with undo.
 *  - WH_MOCK: the mock zones, shelf and feed from canvas boards 1 and 4 (step 3c-3 replaces them with real ones).
 */

const HOME_MODES = ['find', 'ask', 'capture'];

// The kit's shell (classify and find).
const getWhShell = () => require('../pieces/one-thing-shell.ts');

// Home's own guess at what Enter will do (the kit's shared classifier is not used for this): a short line that names a
// note is Find; a line ending in "?" or starting with who, what, when, where, why, how or which is Ask; any other line
// is a thought, so Capture (Enter parks it). A very long or many-lined line is Capture too. files = [{ path, basename,
// aliases? }].
const WH_QUESTION_WORD = /^(who|whom|whose|what|where|when|why|how|which)\b/i;
const WH_LONG_LINE = 300;
const WH_MAX_LINES = 3;
const WH_TITLE_WORDS = 5;

function getWhNamesNote(line, files) {
  if (!files || line.split(' ').length > WH_TITLE_WORDS || /[,;:.!?]/.test(line)) return false;
  return require('../pieces/one-thing-shell.ts').findShellNotes(files, line, 1).length > 0;
}

function getWhGuess(text, files) {
  const raw = String(text || '').trim();
  if (!raw) return 'find';
  const line = raw.replace(/\s+/g, ' ');
  if (line.length > WH_LONG_LINE || raw.split('\n').length > WH_MAX_LINES) return 'capture';
  if (line.endsWith('?')) return 'ask';
  if (getWhNamesNote(line, files)) return 'find';
  return WH_QUESTION_WORD.test(line) ? 'ask' : 'capture';
}

function getWhNextMode(mode) {
  return HOME_MODES[(HOME_MODES.indexOf(mode) + 1) % HOME_MODES.length];
}

// Find: titles and aliases first (kit shellFindNotes), then full text from opts.search, e.g. Omnisearch's search(query)
// (kit shellFindSearch).
function findWh(files, query, options) {
  return getWhShell().shellFindSearch(files, query, options);
}

// Mock data. Strings are the canvas's. Every feed card: a source label, at most 5 actions with Later and Never.
const WH_MOCK = {
  now: {
    label: 'Now · where you left off',
    text: 'Vendor comparison draft. You stopped at the pricing table.',
    when: 'Left at 5:40 PM yesterday',
    path: 'Vendor comparison'
  },
  meeting: {
    label: 'Next event · 2:00 PM',
    title: 'Design review',
    lines: [
      'Last time, the header layout was left open.',
      "You said you'd bring two options.",
      'Still unknown: who signs off.'
    ],
    path: 'Design review'
  },
  since: {
    lines: [
      "Monday's sync notes were split and filed.",
      "Ama's person note gained a line about the budget.",
      'A question about the rollout is waiting for you.'
    ]
  },
  recent: [
    { title: 'Vendor comparison', when: 'Yesterday' },
    { title: 'Monday sync', when: 'Monday' },
    { title: 'Ama', when: 'Monday' },
    { title: 'How caching works', when: 'Friday' }
  ],
  shelf: [
    { name: 'Vendor review', tone: 'accent', art: 'compare' },
    { name: 'Q1 planning', tone: 'paper', art: 'quarter' },
    { name: 'Onboarding guide', tone: 'panel', art: 'steps' },
    { name: 'Hiring loop', tone: 'stone', art: 'loop' },
    { name: 'Team handbook', tone: 'teal', art: 'doc' }
  ],
  feed: [
    {
      id: 'loop1',
      type: 'verbal',
      moment: 'loop',
      shape: 'teal',
      size: 'narrow',
      source: 'Open loops',
      tag: 'Verbal',
      from: 'You said it in Launch sync, 14 October',
      quote: "I'll send Ama the revised budget before the review.",
      actions: [
        { id: 'sent', label: "It's sent", style: 'solid' },
        { id: 'open', label: 'Open note', style: 'line', path: '2026-10-14 Launch sync' }
      ]
    },
    {
      id: 'loop2',
      type: 'resurfaced',
      moment: 'loop',
      shape: 'plain',
      size: 'narrow',
      source: 'Open loops',
      tag: 'Open loops',
      from: 'Parked on 8 September',
      quote: 'Ask IT about the laptop refresh.',
      actions: [
        { id: 'keep', label: 'Still open', style: 'solid' },
        { id: 'done', label: "It's done", style: 'line' }
      ]
    },
    {
      id: 'thin',
      type: 'thin',
      shape: 'arch',
      size: 'narrow',
      source: 'Thin notes',
      tag: 'Thin notes',
      quote: "Vendor scoring criteria. It has a title and two lines. Add what you know while it's fresh?",
      actions: [{ id: 'open', label: 'Add to it', style: 'paper', path: 'Vendor scoring criteria' }]
    },
    {
      id: 'guess',
      type: 'guess',
      shape: 'swept',
      size: 'narrow',
      source: 'Ask',
      tag: 'Ask · best guess',
      quote: 'Launch is probably 12 November.',
      sub: 'Labelled a guess: no note says it.',
      actions: [{ id: 'quotes', label: 'See the quotes', style: 'ink' }]
    },
    {
      id: 'contra',
      type: 'contra',
      shape: 'plain',
      size: 'wide',
      source: 'Contradictions',
      question: 'Launch: 5 November, or the 12th?',
      from: 'Two notes disagree about the launch date',
      quotes: [
        { text: 'Launch target is 5 November.', where: 'Projects / Launch plan · 3 October' },
        { text: 'New target is the 12th of November.', where: 'Meetings / 2026-10-14 Launch sync' }
      ],
      actions: [
        { id: 'open', label: 'Open both', style: 'solid', path: 'Launch plan' },
        { id: 'newer', label: 'The newer one is right', style: 'line' }
      ]
    },
    {
      id: 'learn',
      type: 'explain',
      shape: 'leaf',
      size: 'wide',
      source: 'Learning',
      tag: 'Learning · explainer',
      from: 'From How caching works',
      title: 'How caching works, in three lines',
      list: [
        'A cache keeps a copy close by, so the next read is quick.',
        'Copies go stale, so each one is trusted only until a set time.',
        'Clearing it is safe: it refills, just slower at first.'
      ],
      actions: [
        { id: 'open', label: 'Open note', style: 'solid', path: 'How caching works' },
        { id: 'more', label: 'Explain a bit more', style: 'line' }
      ]
    },
    {
      id: 'recap',
      type: 'recap',
      shape: 'pill',
      size: 'wide',
      source: 'Recap',
      tag: 'Recap · last week',
      text:
        'Most of last week went to the launch: the date moved, security got booked, and the vendor ' +
        'draft started. Hiring was quiet.',
      actions: [{ id: 'recap', label: 'Open recap', style: 'solid' }]
    },
    {
      id: 'person',
      type: 'person',
      moment: 'loop',
      shape: 'circle',
      size: 'circle',
      source: 'People',
      tag: 'People',
      title: 'Ama',
      quote: 'Ama raised the budget again. No owner yet.',
      actions: [{ id: 'open', label: 'Open Ama', style: 'ink', path: 'Ama' }]
    }
  ]
};

// Capture bridge: the raw words go to Tucker's hub inbox as _hub\inbox\YYYYMMDD-HHMMSS-obsidian.md (kit hub addCapture:
// written
// as .tmp, then renamed), or to Inbox\ in this vault when the hub folder is missing. Nothing here makes a task.
// doors = { hub: { add(text) -> name, remove(name) -> true | false (Tucker already took it) } | null,
//           inbox: { add(text) -> path, remove(path) } }
/** The greeting turns to afternoon at noon and to evening at six. */
const WH_NOON_HOUR = 12;
const WH_EVENING_HOUR = 18;

async function getWhPark(text, doors) {
  const currentText = String(text || '').trim();
  if (!currentText) throw new Error('Write something to park first.');
  if (doors.hub) {
    try {
      return { where: 'hub', id: await doors.hub.add(currentText), text: currentText };
    } catch (error) {
      /* the hub would not take it: use Inbox */
    }
  }
  return { where: 'inbox', id: await doors.inbox.add(currentText), text: currentText };
}

// Undo: take the file back. false = it was no longer there (Tucker had already picked it up), so nothing was removed.
async function getWhUnpark(parked, doors) {
  if (parked.where === 'hub') return !!(await doors.hub.remove(parked.id));
  await doors.inbox.remove(parked.id);
  return true;
}

function getWhGreeting(payload) {
  const height = payload.getHours();
  if (height < WH_NOON_HOUR) return 'Good morning';
  return height < WH_EVENING_HOUR ? 'Good afternoon' : 'Good evening';
}

if (typeof module !== 'undefined')
  module.exports = {
    HOME_MODES,
    WH_MOCK,
    getWhGuess,
    getWhNextMode,
    findWh,
    getWhPark,
    getWhUnpark,
    getWhGreeting
  };
