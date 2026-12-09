// caps: notes-write
// Shuttle (mapping): labels on the Scratch page's thoughts, over the page files (scratch-page-files.ts hands in its
// page change and engine hand-over). A label is the tag on the thought's line. Buy, Idea and Later (any label but
// Todo) also flag the thought for intake: it goes to Inbox/Raw as a note that carries the tag, and its stamp gets
// sentOn and sentPath. A Todo is NOT sent (the engine would only make a junk zettel of it): the checkbox and tag are
// written on the page and the Todo filer (todo-filer.ts) files it into a matching project note, when one fits.
// "No label", or any other label, releases the thought first: a sent note is taken back out of the inbox (refused
// when intake already took it) and a filed Todo's two lines are taken back out of its project note (refused when the
// line was ticked or edited there). With no engine hand-over (engine switched off) the label is still saved on the
// page, without the flag. A Todo landing on the page is told to the filer (todo-filing-hub.ts). Tested in Node
// (test/home/scratch-label-files.test.js, scratch-label-todo-files.test.js).
const {
  getThoughts,
  setStamp,
  setThoughtLabel,
  setThoughtDone
} = require('../../../bolts/src/scratch-page/scratch-page.js');
const { TODO_TAG } = require('../../../bolts/src/scratch-page/scratch-label.js');
const { getTodoLines } = require('../../../bolts/src/todo-filing/todo-note-lines.js');
const { findThought, getFileStamp, getBulletText } = require('./scratch-page-text.ts');
const { notifyTodoLanded } = require('./todo-filing-hub.ts');

type Place = { day: number; thought: number; identity?: { written: string | null; words: string } };
type Failure = { ok: false; error: string };
type Done = { ok: true };
type PageOutcome = { page: any } | Failure;
type HandOver = {
  send: (note: { name: string; text: string }) => Promise<string | null>;
  takeBack: (path: string) => Promise<boolean>;
};
type FilingAccess = {
  takeBack: (path: string, lines: string[]) => Promise<{ ok: true; triedFor: number } | { ok: false }>;
};
type LabelDeps = {
  changePage: (edit: (page: any) => Promise<PageOutcome> | PageOutcome) => Promise<Done | Failure>;
  handOver: HandOver | null;
  getFiling: () => FilingAccess | null;
  getNow: () => Date;
};
type Found = { thought: any; place: { day: number; thought: number } };

const NOT_ON_PAGE = 'That thought is not on the page';
const ALREADY_FILED = 'Intake already took that thought';
const LINE_CHANGED = 'That todo was ticked or changed in its project note';
const TICK_IN_NOTE = 'That todo is filed: tick it in the project note';

/** @returns the thought at the place on a page */
function getThoughtAt(page: any, place: { day: number; thought: number }): any {
  return getThoughts(page.days[place.day])[place.thought];
}

/** @returns the stamp without the sent and filed marks (null when nothing else is left); triedFor, when given, is the
 * count of open projects a Todo the person took back counts as tried against (it is not matched again) */
function getReleasedStamp(stamp: any, triedFor?: number): object | null {
  const rest = { ...stamp };
  delete rest.sentOn;
  delete rest.sentPath;
  delete rest.filedTo;
  delete rest.filedOn;
  if (triedFor !== undefined) rest.triedFor = triedFor;
  return Object.keys(rest).length ? rest : null;
}

/** Takes a filed Todo's two lines back out of its project note; null when the thought is not filed. */
async function takeFiledBack(deps: LabelDeps, page: any, place: Place): Promise<{ triedFor: number } | Failure | null> {
  const thought = getThoughtAt(page, place);
  const filedTo = thought.stamp && thought.stamp.filedTo;
  if (!filedTo) return null;
  const filing = deps.getFiling();
  const day = page.days[place.day].date || thought.stamp.written;
  const taken = filing ? await filing.takeBack(filedTo, getTodoLines(thought.text, day)) : { ok: false as const };
  return taken.ok ? { triedFor: taken.triedFor } : { ok: false, error: LINE_CHANGED };
}

/** Releases the thought: its sent note leaves the inbox and its filed lines leave the project note; refused when
 * intake already took the note or the person changed the filed line. */
async function releaseThought(deps: LabelDeps, page: any, place: Place): Promise<PageOutcome> {
  const stamp = getThoughtAt(page, place).stamp;
  if (stamp && stamp.sentOn) {
    const isBack = Boolean(deps.handOver && stamp.sentPath && (await deps.handOver.takeBack(stamp.sentPath)));
    if (!isBack) return { ok: false, error: ALREADY_FILED };
  }
  const filed = await takeFiledBack(deps, page, place);
  if (filed && 'error' in filed) return filed;
  const triedFor = filed && 'triedFor' in filed ? filed.triedFor : undefined;
  return { page: setStamp(page, place, getReleasedStamp(stamp, triedFor)) };
}

/** Sends the (already labelled, already released) thought on as a note with its tag and flags it. */
async function setFlag(deps: LabelDeps, page: any, place: Place): Promise<PageOutcome> {
  const { handOver } = deps;
  if (!handOver) return { page };
  const thought = getThoughtAt(page, place);
  const moment = deps.getNow();
  const path = await handOver.send({ name: `${getFileStamp(moment)}-scratch.md`, text: getBulletText(thought) });
  if (!path) return { page }; // (the label stays, the flag does not)
  return { page: setStamp(page, place, { ...(thought.stamp || {}), sentOn: moment.toISOString(), sentPath: path }) };
}

/** @returns whether the thought already is what the label asks for (same label, flagged exactly when it should be) */
function isAsLabelled(thought: any, label: string | null): boolean {
  const stamp = thought.stamp || {};
  const isFlagWanted = label !== null && label !== TODO_TAG;
  const isRightLabel = (thought.label || null) === label;
  return isRightLabel && Boolean(stamp.sentOn) === isFlagWanted && !(stamp.filedTo && label !== TODO_TAG);
}

/** Changes the label of one thought on the page: label written, old sent/filed state released, new flag set. */
async function changeLabel(deps: LabelDeps, page: any, change: { found: Found; label: string | null }) {
  const { found, label } = change;
  const labelled = setThoughtLabel(page, found.place, label);
  const stamp = found.thought.stamp || {};
  const released =
    stamp.sentOn || stamp.filedTo ? await releaseThought(deps, labelled, found.place) : { page: labelled };
  if ('error' in released) return released;
  return label !== null && label !== TODO_TAG ? setFlag(deps, released.page, found.place) : released;
}

/** Puts a label (a tag from the list) on a thought, or clears it (null). Any label but Todo flags the thought for
 * intake; a Todo is told to the filer once it is on the page. */
async function setLabel(deps: LabelDeps, place: Place, label: string | null): Promise<Done | Failure> {
  let isNewTodo = false;
  const result = await deps.changePage(async (page) => {
    const found = findThought(page, place);
    if (!found) return { ok: false, error: NOT_ON_PAGE } as Failure;
    if (isAsLabelled(found.thought, label)) return { page };
    isNewTodo = label === TODO_TAG && found.thought.label !== TODO_TAG;
    return changeLabel(deps, page, { found, label });
  });
  if (result.ok && isNewTodo) notifyTodoLanded();
  return result;
}

/** Ticks or unticks a Todo; a thought that is not a Todo is refused, and so is a Todo filed into a project (it is
 * ticked there). Nothing is sent or touched in the inbox. */
function setDone(deps: LabelDeps, place: Place, isDone: boolean): Promise<Done | Failure> {
  return deps.changePage((page) => {
    const found = findThought(page, place);
    if (!found) return { ok: false, error: NOT_ON_PAGE } as Failure;
    if (found.thought.label !== TODO_TAG) return { ok: false, error: 'That thought is not a Todo' } as Failure;
    if (found.thought.stamp && found.thought.stamp.filedTo) return { ok: false, error: TICK_IN_NOTE } as Failure;
    return { page: setThoughtDone(page, found.place, isDone) };
  });
}

if (typeof module !== 'undefined') module.exports = { setLabel, setDone };
