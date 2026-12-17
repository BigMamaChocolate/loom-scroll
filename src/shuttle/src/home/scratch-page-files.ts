// caps: notes-read, notes-write
// Shuttle (mapping): the files behind the Scratch page. It reads and creates Scratch.md, adds a thought under Today
// (newest day on top), adds a sub-bullet under the newest one, edits a thought's words in place (stamp: editedAt),
// keeps one with a "because", lets one go (into <Scratch let go folder>/<month>.md, Scratch/Let go by default), sends
// one on (to the
// note engine's inbox through makeEngineHandOver, marked sent on the page) and takes it back. The page's text and
// stamps come from the pure Scratch page bolts; this file only talks to the vault adapter.
// Nothing is ever deleted: a thought let go is copied to its month file first and only then taken off the page; the
// one file removed is a sent note on "take back", and that is the engine hand-over's own copy.
// A failed write never throws. Every operation returns { ok: true } or { ok: false, error }, and the page is written
// once, as a whole, so a write that fails leaves the page as it was. Tested on a fake adapter in Node
// (test/home/scratch-page-files.test.js).
const {
  readPage,
  writePage,
  setStamp,
  appendThought,
  appendSubBullet,
  setThoughtText,
  getThoughts
} = require('../../../bolts/src/scratch-page/scratch-page.js');
const { DEFAULT_TAGS } = require('../../../bolts/src/scratch-page/scratch-label.js');
const { setLabel, setDone } = require('./scratch-label-files.ts');
const { moveTodoIntoProject, markTodoTried } = require('./scratch-filing-files.ts');
const { getFilingAccess } = require('./todo-filing-hub.ts');
const { getEditedWords } = require('./scratch-page-typing.ts');
const { runInPageQueue } = require('./scratch-page-queue.ts');
const { getVaultPath } = require('./vault-path.ts');
const { makeEngineHandOver } = require('../../../bolts/src/hand-notes-to-engine/hand-notes-to-engine.ts');
const { makeFolder } = require('../../../bolts/src/vault-files/vault-files.ts');
const { getFolderNames } = require('../../../bolts/src/folder-names/folder-names.ts');
const { DEFAULT_SCRATCH_PAGE } = require('../look/folders-settings.ts');
const { buildStampContext } = require('../../../bolts/src/scratch-page/stamp-context.js');
const { getRestingThoughts } = require('../../../bolts/src/scratch-page/past-fourteen-days.js');
const { makeKeptCheck } = require('../../../bolts/src/scratch-page/keep-rules.js');
const { makeNamesDay } = require('../../../bolts/src/scratch-page/names-day.js');
const {
  getLocalDay,
  getFileStamp,
  findThought,
  addNewDayOnTop,
  getDayIndexFor,
  getBulletText,
  getLetGoText
} = require('./scratch-page-text.ts');

// The parts of Obsidian's vault adapter this file uses.
type PageAdapter = {
  exists: (path: string) => Promise<boolean>;
  read: (path: string) => Promise<string>;
  write: (path: string, text: string) => Promise<unknown>;
  mkdir: (path: string) => Promise<unknown>;
};
type HandOver = {
  send: (note: { name: string; text: string }) => Promise<string | null>;
  takeBack: (path: string) => Promise<boolean>;
};
// the day and the thought (thoughts only) on the page; identity (the time written and the words as drawn) is how the
// thought is found again when the page changed since it was drawn
type Place = { day: number; thought: number; identity?: { written: string | null; words: string } };
type Failure = { ok: false; error: string };
type Done = { ok: true };
type Facts = Record<string, unknown>;
// Loom-Pages hands in its keep rule: the thoughts of a page the rest must also keep (Loom-Scroll hands none)
type RestOptions = { getKeptThoughts?: (page: any) => Set<any> };
type PageOutcome = { page: any } | Failure; // the changed page, or why not
type Edit = (page: any) => Promise<PageOutcome> | PageOutcome;
type Setup = {
  adapter: PageAdapter;
  pagePath: string;
  handOver: HandOver | null;
  getNow: () => Date;
  tags: string[]; // the tags that read as labels
  letGoFolder: string; // where a thought let go is kept (the Scratch, let go folder)
  runQueued: typeof runInPageQueue; // how a page change takes its turn
};

const DEFAULT_PAGE_PATH = DEFAULT_SCRATCH_PAGE;
const PAGE_TITLE = '# Scratch\n\n';
const MONTH_LENGTH = 7; // 'YYYY-MM'

/** @returns the error as words */
function getErrorWords(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
/** @returns a failed outcome */
function fail(error: string): Failure {
  return { ok: false, error };
}

/** @returns the page's text, or `missing` when there is no page yet */
async function readText(setup: Setup, missing = ''): Promise<string> {
  return (await setup.adapter.exists(setup.pagePath)) ? setup.adapter.read(setup.pagePath) : missing;
}

/** Reads the page (missing = the text to start from when there is no page yet), applies the edit, writes the result
 * once. Nothing is written when the edit says no. */
function changePage(setup: Setup, edit: Edit, missing = ''): Promise<Done | Failure> {
  return setup.runQueued(setup.pagePath, async () => {
    try {
      const outcome = await edit(readPage(await readText(setup, missing), setup.tags));
      if ('error' in outcome) return outcome;
      await setup.adapter.write(setup.pagePath, writePage(outcome.page));
      return { ok: true } as Done;
    } catch (error) {
      return fail(getErrorWords(error));
    }
  });
}

/** @returns whether the page is there, and its parsed days */
async function readScratchPage(setup: Setup): Promise<{ ok: true; hasPage: boolean; page: any } | Failure> {
  try {
    const isThere = await setup.adapter.exists(setup.pagePath);
    return { ok: true, hasPage: isThere, page: readPage(await readText(setup), setup.tags) };
  } catch (error) {
    return fail(getErrorWords(error));
  }
}

/** Makes Scratch.md (a title only) when it is not there; a page that is there is never touched. */
function createScratchPage(setup: Setup): Promise<Done | Failure> {
  return runInPageQueue(setup.pagePath, async () => {
    try {
      if (!(await setup.adapter.exists(setup.pagePath))) await setup.adapter.write(setup.pagePath, PAGE_TITLE);
      return { ok: true } as Done;
    } catch (error) {
      return fail(getErrorWords(error));
    }
  });
}

/** Adds a thought with its stamp (time and the facts known now) at the top of Today (newest first); makes the page
 * and the day. */
async function addThought(
  setup: Setup,
  entry: { text: string; facts?: Facts; at?: Date; captureName?: string; subs?: { text: string; depth: number }[] }
): Promise<Done | Failure> {
  const words = String(entry.text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!words) return fail('There is nothing to add');
  const isEarlier = entry.at instanceof Date && !Number.isNaN(entry.at.getTime());
  const moment = isEarlier ? (entry.at as Date) : setup.getNow(); // (a capture from earlier keeps its own day and time)
  const date = getLocalDay(moment);
  const stamp = {
    written: moment.toISOString(),
    context: buildStampContext(entry.facts || {}),
    ...(entry.captureName ? { captureName: entry.captureName } : {})
  };
  return changePage(
    setup,
    (page) => {
      // (a phone capture that is already on the page, from a drain that stopped before the file moved: not twice)
      if (entry.captureName && isCaptureOnPage(page, entry.captureName)) return { page };
      return page.days.some((day: any) => day.date === date)
        ? { page: appendThought(page, { date, text: words, subs: entry.subs }, stamp) }
        : {
            page: addNewDayOnTop(
              page,
              { date, text: words, stamp, subs: entry.subs },
              isEarlier ? getDayIndexFor(page, date) : undefined
            )
          };
    },
    PAGE_TITLE
  );
}

/** @returns whether a thought on the page came from the phone capture file of this name */
function isCaptureOnPage(page: any, captureName: string): boolean {
  return page.days.some((day: any) =>
    getThoughts(day).some((thought: any) => thought.stamp && thought.stamp.captureName === captureName)
  );
}

/** Adds a sub-bullet (no stamp) under the newest thought of Today (the first one); refused when there is none. */
async function addSubBullet(setup: Setup, entry: { text: string; depth: number }): Promise<Done | Failure> {
  if (!String(entry.text || '').trim()) return fail('There is nothing to add');
  const date = getLocalDay(setup.getNow());
  return changePage(setup, (page) => {
    const day = page.days.findIndex((each: any) => each.date === date);
    if (day < 0 || !getThoughts(page.days[day]).length) return fail('There is no thought today to put it under');
    return { page: appendSubBullet(page, { day, thought: 0 }, entry) };
  });
}

/** Adds a sub-bullet (no stamp) at the end of one thought, whichever day it is on (found by its place and identity, as
 * an edit finds it); refused when it is no longer on the page. The level is held to one below the last line. */
async function addSubBulletAt(
  setup: Setup,
  place: Place,
  entry: { text: string; depth: number }
): Promise<Done | Failure> {
  if (!String(entry.text || '').trim()) return fail('There is nothing to add');
  return changePage(setup, (page) => {
    const found = findThought(page, place);
    if (!found) return fail('That thought is not on the page');
    return { page: appendSubBullet(page, found.place, entry) };
  });
}

/** Changes a thought's words in place. The stamp stays and gets editedAt (the time now), which the keep rules read as
 * "edited later". Unchanged or emptied words write nothing (the old words stay: nothing is ever deleted). */
async function editThought(setup: Setup, place: Place, typed: string): Promise<Done | Failure> {
  return changePage(setup, (page) => {
    const found = findThought(page, place);
    if (!found) return fail('That thought is not on the page');
    const words = getEditedWords(found.thought.text, typed);
    if (!words) return { page };
    const changed = setThoughtText(page, found.place, words);
    return {
      page: setStamp(changed, found.place, { ...(found.thought.stamp || {}), editedAt: setup.getNow().toISOString() })
    };
  });
}

/** Keeps a thought: its stamp gets the reason (the keep rules read a because as kept). */
async function keepThought(setup: Setup, place: Place, because: string): Promise<Done | Failure> {
  const reason = String(because || '').trim();
  if (!reason) return fail('Keeping needs a reason');
  return changePage(setup, (page) => {
    const found = findThought(page, place);
    if (!found) return fail('That thought is not on the page');
    return { page: setStamp(page, found.place, { ...(found.thought.stamp || {}), because: reason }) };
  });
}

/** Copies the thought (sub-bullets and stamp too) to the month's Let go file; the page is not touched. */
async function copyToLetGo(setup: Setup, place: Place): Promise<Done | Failure> {
  try {
    const found = findThought(readPage(await readText(setup), setup.tags), place);
    if (!found) return fail('That thought is not on the page');
    const file = `${setup.letGoFolder}/${getLocalDay(setup.getNow()).slice(0, MONTH_LENGTH)}.md`;
    await makeFolder(setup.adapter, setup.letGoFolder);
    const existing = (await setup.adapter.exists(file)) ? await setup.adapter.read(file) : '';
    await setup.adapter.write(file, getLetGoText(existing, found.day, found.thought));
    return { ok: true };
  } catch (error) {
    return fail(getErrorWords(error));
  }
}

/** Lets a thought go: copied to Scratch/Let go/<month>.md first, then taken off the page. The copy and the removal
 * are one task in the page queue, so a second tap (or the 14-day rest) cannot slip between them. */
function moveThoughtToLetGo(setup: Setup, place: Place): Promise<Done | Failure> {
  return runInPageQueue(setup.pagePath, async () => {
    const copied = await copyToLetGo(setup, place);
    if (!copied.ok) return copied;
    try {
      // (the page edit is inline: changePage would queue behind this very task)
      const page = readPage(await readText(setup), setup.tags);
      const found = findThought(page, place);
      if (!found) return fail('That thought is not on the page');
      const days = page.days.map((day: any) =>
        day === found.day ? { ...day, items: day.items.filter((item: any) => item !== found.thought) } : day
      );
      await setup.adapter.write(setup.pagePath, writePage({ days }));
      return { ok: true } as Done;
    } catch (error) {
      return fail(getErrorWords(error));
    }
  });
}

/** The 14-day rest: every untouched thought of a day over 14 days old (the S3 keep rules, a thought that names a day
 * and a sent one included) goes to Scratch/Let go/<month>.md in one write, then off the page in one write. A failed
 * Let go write leaves the page untouched; nothing found writes nothing. Says no count. */
function moveRestingThoughtsToLetGo(setup: Setup, options: RestOptions = {}): Promise<Done | Failure> {
  return runInPageQueue(setup.pagePath, () => moveRestingNow(setup, options));
}

/** The 14-day rest itself; it runs inside the page queue. */
async function moveRestingNow(setup: Setup, options: RestOptions): Promise<Done | Failure> {
  try {
    if (!(await setup.adapter.exists(setup.pagePath))) return { ok: true };
    const page = readPage(await setup.adapter.read(setup.pagePath), setup.tags);
    const isKeptByRules = makeKeptCheck(page.days, {
      getEditedAt: (thought: any) => (thought.stamp && thought.stamp.editedAt) || null,
      namesDay: makeNamesDay(page.days)
    });
    // (only Loom-Pages hands in a rule: a line under a heading, kept for Me or with a box mark stays)
    const marked = options.getKeptThoughts ? options.getKeptThoughts(page) : new Set<any>();
    const isKept = (thought: any) => isKeptByRules(thought) || marked.has(thought);
    const resting = getRestingThoughts(page.days, getLocalDay(setup.getNow()), isKept);
    if (!resting.length) return { ok: true };
    const going = new Set(resting.map((each: any) => each.thought));
    const file = `${setup.letGoFolder}/${getLocalDay(setup.getNow()).slice(0, MONTH_LENGTH)}.md`;
    await makeFolder(setup.adapter, setup.letGoFolder);
    let text = (await setup.adapter.exists(file)) ? await setup.adapter.read(file) : '';
    for (const each of resting) {
      const day = page.days.find((candidate: any) => candidate.items.includes(each.thought));
      text = getLetGoText(text, day, each.thought);
    }
    await setup.adapter.write(file, text);
    const days = page.days.map((day: any) => ({ ...day, items: day.items.filter((item: any) => !going.has(item)) }));
    await setup.adapter.write(setup.pagePath, writePage({ days }));
    return { ok: true };
  } catch (error) {
    return fail(getErrorWords(error));
  }
}

/** Sends a thought on: its words and sub-bullets as one note in Inbox/Raw; the page marks it sent. A page write that
 * fails takes the note back, so nothing is half-sent. */
async function sendThoughtOn(setup: Setup, place: Place): Promise<Done | Failure> {
  const { handOver } = setup;
  if (!handOver) return fail('Sending on is not set up');
  let sentPath = '';
  const moment = setup.getNow();
  const result = await changePage(setup, async (page) => {
    const found = findThought(page, place);
    if (!found) return fail('That thought is not on the page');
    if (found.thought.stamp && found.thought.stamp.sentOn) return fail('That thought was already sent');
    const note = { name: `${getFileStamp(moment)}-scratch.md`, text: getBulletText(found.thought) };
    const path = await handOver.send(note);
    if (!path) return fail('The note engine did not take it');
    sentPath = path;
    const sent = { ...(found.thought.stamp || {}), sentOn: moment.toISOString(), sentPath: path };
    return { page: setStamp(page, found.place, sent) };
  });
  if (!result.ok && sentPath) await handOver.takeBack(sentPath).catch(() => false);
  return result;
}

/** Takes a sent thought back: the sent note leaves Inbox/Raw (if the engine has not taken it) and the mark goes. */
async function takeThoughtBack(setup: Setup, place: Place): Promise<Done | Failure> {
  const { handOver } = setup;
  if (!handOver) return fail('Sending on is not set up');
  return changePage(setup, async (page) => {
    const found = findThought(page, place);
    if (!found) return fail('That thought is not on the page');
    const stamp = found.thought.stamp;
    if (!stamp || !stamp.sentOn || !stamp.sentPath) return fail('That thought was not sent');
    if (!(await handOver.takeBack(stamp.sentPath))) return fail('The note is no longer in the inbox');
    const rest = { ...stamp };
    delete rest.sentOn;
    delete rest.sentPath;
    return { page: setStamp(page, found.place, Object.keys(rest).length ? rest : null) };
  });
}

/**
 * @param options adapter = the vault adapter; pagePath = the page's vault path (a settings key, default Scratch.md);
 * handOver = makeEngineHandOver(...); now = the time now (a test sets it); folders = the folder-names table's names
 * (the let go folder and the engine's raw box; a missing name is today's)
 * @returns the page operations; each one reads the page fresh, changes it, writes it once
 */
function makeScratchPageFiles(options: {
  adapter: PageAdapter;
  pagePath?: string;
  handOver?: HandOver | null;
  shouldUseEngine?: boolean; // make the engine hand-over here (the view asks by name); isEngineOn is the engine switch
  isEngineOn?: () => boolean;
  now?: () => Date;
  labelTags?: string[]; // the tags that read as labels (getLabelTags of the settings list); default: the four
  filing?: { takeBack: (path: string, lines: string[]) => Promise<any> } | null; // default: the PC's filer (the hub)
  folders?: unknown;
  // a caller already inside a page queue job hands a runner that runs the change at once
  runQueued?: typeof runInPageQueue;
}) {
  const names = getFolderNames(options.folders);
  const engineHandOver = options.shouldUseEngine
    ? makeEngineHandOver({ adapter: options.adapter, isOn: options.isEngineOn, getFolder: () => names.inboxRaw })
    : null;
  const setup: Setup = {
    adapter: options.adapter,
    pagePath: getVaultPath(options.pagePath || DEFAULT_PAGE_PATH),
    handOver: options.handOver || engineHandOver,
    getNow: options.now || (() => new Date()),
    tags: options.labelTags || DEFAULT_TAGS,
    letGoFolder: names.scratchLetGo,
    runQueued: options.runQueued || runInPageQueue
  };
  const labelDeps = {
    changePage: (edit: Edit) => changePage(setup, edit),
    handOver: setup.handOver,
    getFiling: () => (options.filing !== undefined ? options.filing : getFilingAccess()),
    getNow: setup.getNow
  };
  const filingDeps = { changePage: labelDeps.changePage, getNow: setup.getNow };
  return {
    readScratchPage: () => readScratchPage(setup),
    createScratchPage: () => createScratchPage(setup),
    addThought: (entry: { text: string; facts?: Facts; at?: Date; captureName?: string }) => addThought(setup, entry),
    addSubBullet: (entry: { text: string; depth: number }) => addSubBullet(setup, entry),
    addSubBulletAt: (place: Place, entry: { text: string; depth: number }) => addSubBulletAt(setup, place, entry),
    editThought: (place: Place, typed: string) => editThought(setup, place, typed),
    keepThought: (place: Place, because: string) => keepThought(setup, place, because),
    moveThoughtToLetGo: (place: Place) => moveThoughtToLetGo(setup, place),
    moveRestingThoughtsToLetGo: (restOptions?: RestOptions) => moveRestingThoughtsToLetGo(setup, restOptions),
    sendThoughtOn: (place: Place) => sendThoughtOn(setup, place),
    takeThoughtBack: (place: Place) => takeThoughtBack(setup, place),
    setThoughtLabel: (place: Place, label: string | null) => setLabel(labelDeps, place, label),
    setThoughtDone: (place: Place, isDone: boolean) => setDone(labelDeps, place, isDone),
    moveTodoIntoProject: (place: Place, project: { path: string }, writeNote: (lines: string[]) => Promise<boolean>) =>
      moveTodoIntoProject(filingDeps, place, { path: project.path, writeNote }),
    markTodoTried: (place: Place, projectCount: number) => markTodoTried(filingDeps, place, projectCount)
  };
}

if (typeof module !== 'undefined') module.exports = { makeScratchPageFiles, DEFAULT_PAGE_PATH };
