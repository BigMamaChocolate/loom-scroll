// caps: notes-read
// Bolts (rules) job `tasks` (kind task; subject: the note path for a task note, "path|line text" for a line): the
// things to do, so Home can hand one over at a time (the mapper is shuttle/src/maps/tasks-map.ts). One finding per
//   - task note: `type: task` (any letter case), which takes in the notes Tucker's pouch writes (tk, type: task,
//     status: active); and per
//   - line: every unchecked "- [ ]" line of any other note, a line written twice in one note counting once. (With
//     conv.frontMatterMarks, Personal: only notes with the front matter tag `todo`, and `type: task` notes.)
// Left out: event notes (their lines are the Open loops card), a note whose status is done, resting, closed, dropped,
// archived or cancelled (all its findings), and notes in a hidden folder or one named templates, _attachments,
// _phone-inbox, screenshots or sources (any depth, any case).
// data: { as: 'note' | 'line', path, basename, created, text, raw?, order }. text = what the card says: the front
// matter title, else the note's name without a date at its start; for a line, the line without its box. raw = the
// line as written (the Done button ticks it). created = when the note was made (its ctime, else its mtime): the
// mapper deals the longest-waiting first, and ticking a line (which changes mtime) must not move the others. order =
// -1 for a note, else the line's place among the note's unchecked lines (0, 1, ...).
// Read-only: the Done button is in apply-task-card-action.ts (this job's apply).
// kit requires (dev/tools/to-modules.js)
import type { Job, NoteMeta } from '../contracts/contracts-types.ts';

const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { scanNote, getIsMeeting } = require('../zones/zones.js');
const { applyTaskAction } = require('./apply-task-card-action.ts');
const { getHasFrontMatterTag } = require('../front-matter-tag/front-matter-tag.js');

const SKIPPED_FOLDER = /^(templates|_attachments|_phone-inbox|screenshots|sources)$/i;
const CLOSED_STATUS = /^(done|resting|closed|dropped|archived|cancell?ed)$/i;
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}\s+/;
const NOTE_ORDER = -1;
const TASK_CAP = 2000; // (the floor of the cap)
const TASKS_PER_NOTE = 10; // (the cap grows with the notes read: 10 tasks each, so a big vault loses none)

type Task = { subject: string; data: Record<string, unknown> };

const getIsPlainNote = (path: string): boolean => {
  const folders = path.split('/').slice(0, -1);
  return /\.md$/i.test(path) && !folders.some((folder) => folder.startsWith('.') || SKIPPED_FOLDER.test(folder));
};
const getIsTaskNote = (note: NoteMeta): boolean => !!note.fm && String(note.fm.type || '').toLowerCase() === 'task';
const getIsClosed = (note: NoteMeta): boolean => !!note.fm && CLOSED_STATUS.test(String(note.fm.status || ''));

// With conv.frontMatterMarks (Personal) the boxes of a note are tasks only when its front matter tags hold `todo`
// (a `type: task` note keeps its own lines); a table without marks (Work) takes the boxes of any plain note.
const getFeedsBoxes = (note: NoteMeta, conv?: any): boolean =>
  !conv?.frontMatterMarks || getIsTaskNote(note) || getHasFrontMatterTag(note, conv.frontMatterMarks.todo);

function getTaskTitle(note: NoteMeta): string {
  const title = note.fm && note.fm.title;
  return typeof title === 'string' && title.trim() ? title.trim() : note.basename.replace(DATE_PREFIX, '');
}

/** @param {NoteMeta} note @param {string} text @returns {Task[]} the note if it is a task note, then its lines */
function getTasksOf(note: NoteMeta, text: string, conv?: any): Task[] {
  const here = { path: note.path, basename: note.basename, created: note.ctime || note.mtime || 0 };
  const tasks: Task[] = [];
  if (getIsTaskNote(note)) {
    const noteData = { as: 'note', ...here, text: getTaskTitle(note), order: NOTE_ORDER };
    tasks.push({ subject: note.path, data: noteData });
  }
  const said = new Set<string>();
  const boxes = getFeedsBoxes(note, conv) ? scanNote(text).loops : [];
  for (const line of boxes as { raw: string; text: string }[]) {
    if (said.has(line.text)) continue;
    said.add(line.text);
    const lineData = { as: 'line', ...here, text: line.text, raw: line.raw, order: said.size - 1 };
    tasks.push({ subject: `${note.path}|${line.text}`, data: lineData });
  }
  return tasks;
}

const loomJobTasks: Job = {
  id: 'tasks',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['task'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: TASK_CAP,
  capPerNote: TASKS_PER_NOTE,
  caps: ['notes-read'],
  reads: (note, conv) => getIsPlainNote(note.path) && !getIsMeeting(note) && getFeedsBoxes(note, conv),
  apply: applyTaskAction,
  // one note's tasks (none for a closed note): the runner keeps them per note (contract runNote), run(ctx) joins them
  async runNote(note, ctx) {
    if (getIsClosed(note)) return [];
    const text = await ctx.read(note.path);
    return getTasksOf(note, String(text || ''), ctx.conv).map((task) => {
      const input = { kind: 'task', subject: task.subject, note, text, data: task.data, now: ctx.now };
      return makeLoomFinding(loomJobTasks, input);
    });
  },
  async run(ctx) {
    const found = [];
    for (const note of ctx.notes.filter((each: NoteMeta) => loomJobTasks.reads(each, ctx.conv))) {
      found.push(...(await loomJobTasks.runNote!(note, ctx)));
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobTasks };
