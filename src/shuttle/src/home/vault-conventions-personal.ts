// caps: none
// Shuttle: the Personal vault's conventions (contract: Conventions table): people, learning, decisions, quotes, loops,
// thin notes, and events and projects (scanned with the other table's limits).
// Jobs read these through ctx.conv. An event is a note with `type: event` and a `date:`. What Home counts as an
// event is decided by getIsMeeting (bolts zones/zones-text.js): it takes `type: event` and `type: meeting` (any letter
// case) with a `date:`, and does not read these conventions. `meeting.type` here is the type the sorting bolts
// (sort-rules, sort-label) file a note as, so the Personal sorter writes `type: event`.
const { LOOM_SORTING_HINTS } = require('./sorting-hints.ts');
const { INTAKE_FOLDERS } = require('../../../bolts/src/intake-types/intake-types.ts');
// Inbox and Tasks are no intake folders; the intake folders (Attachments, Voice, Photos, Clips) come from the table
const SKIPPED_FOLDERS = new RegExp('^(Inbox|Tasks|' + INTAKE_FOLDERS.join('|') + ')(\\/|$)');
const LOOM_CONV_PERSONAL = {
  meeting: {
    type: 'event',
    dateField: 'date',
    timeField: 'time',
    projectField: 'project',
    recapHeading: 'recap',
    agendaHeading: 'agenda',
    loopLine: '- [ ] ',
    mePrefix: /^(?:me|i)\s*:\s*(.+)$/i
  },
  project: {
    type: 'project',
    coverField: 'cover',
    themeField: 'theme',
    closedStatus: /^(done|archived|closed|dropped)$/i
  },
  person: { type: 'person', roleField: 'role', aliasesField: 'aliases', linkField: 'people' },
  learning: { type: 'learning', folder: /(^|\/)Learning\//i },
  decision: { type: 'decision', folder: /(^|\/)Decisions?\//i },
  // a Zettel (in Zettels/, or tagged zettel) is read as a learning note by the words and learning jobs
  zettel: { tag: /^zettels?$/i, folder: /(^|\/)Zettels\//i },
  // a note the phone's screenshot shortcut made (filed by file-screenshot-notes); `thin` skips type: screenshot
  screenshot: { type: 'screenshot', folder: /(^|\/)Screenshots\// },
  // (Voice: dictated notes are reviewed on their own card; like Inbox, where they used to land, they are no thin notes.
  // Tasks: a to-do screenshot makes one short note per line there, which the Next task card will deal, not thin notes)
  skippedFolders: SKIPPED_FOLDERS,
  skippedNames: /^README$/i,
  // a `youtube:` link typed into a note's front matter makes a video card (the forgotten job)
  typedVideo: true,
  sorting: LOOM_SORTING_HINTS,
  quoteName: /^quotes?$/i,
  // a note filed here is all quotes, one a line, tagged or not
  quoteFolder: /^Attachments\/Quotes?\//i,
  quoteTag: /(^|\s)#quotes?\b/i,
  // a note tagged quote in its properties (or kind: quote) is a quote: its own text, not its links
  quoteNoteTag: /^quotes?$/i,
  // Front matter picks the card (user, 2026-11-23): a note makes Look back, Open loop, Ask or Next task only with its
  // mark in `tags:` (a #tag in the body is no mark), an explainer only with `type: learning`, a Quote only as a quote
  // note. The body only supplies the words. A table without this entry (Work) keeps reading the body.
  frontMatterMarks: { recap: 'recap', loop: 'loop', question: 'question', todo: 'todo' },
  scanLimits: {
    meetings: 500,
    loops: 600,
    changes: 100,
    projects: 500,
    thin: 60,
    words: 30,
    quotes: 40,
    quoteFindings: 2000
  },
  windows: { changesDays: 30 }
};

if (typeof module !== 'undefined') module.exports = { LOOM_CONV_PERSONAL };
