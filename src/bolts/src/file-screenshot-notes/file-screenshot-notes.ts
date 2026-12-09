// caps: notes-write
// Files what read-phone-screenshots read: each shot becomes a note Screenshots\YYYY-MM-DD <title>.md (with its
// picture moved to Attachments\Screenshots\YYYY-MM\<stamp>.jpg when kept: picture), and its intake moves to
// _phone-inbox\done\shots\YYYYMM\ (never deleted; a repeat goes there too, unfiled). Through app.vault.adapter only,
// so it runs on a phone and on the PC.
// Filing is Keep: a screenshot note is written with status: kept (an old one too) and its engine copy is made at once.
// A dictated note (kind: voice, the "Loom voice" Shortcut) is filed the same way as Voice\YYYY-MM-DD <title>.md with
// type: voice; the Home card reads it like a screenshot (find-new-screenshot-notes).
// Every filing is one undo step, kept in done\shots\last-filing.json.
// A shot filed with the kind event, person, project or to-do also makes that thing (file-kind-notes.ts, from
// make-notes-from-kind): Events\, People\, Projects\ or Tasks\ beside the screenshot, which stays as their source and
// gets a made: line naming them. The same undo step takes them back. The review answer may carry name (the title or
// name the user typed) and pick (the person they chose when two matched).
// findPeople(adapter, name) -> [{ path, name }]: the People notes a name matches (for the review window's chips)
// getShotTitle(body, taken) -> a file-name-safe title: the first text line (60 characters), else "Screenshot HH-MM"
// (the session's folders = the folder-names table's names: where the notes, pictures and media go; a missing name is
// today's)
// bringInShots(adapter) -> { filed: [{ notePath, title }], waiting: names, reasons: [{ name, reason }], seen: names }
//   (each waiting name has one reason, see inbox-record/waiting-reasons; a link that needs the network is offline)
// undoLastFiling(adapter, trash) -> { done, error? }: the last note is trashed with trash(path) (the plugin passes
//   Obsidian's trash), the picture and the intake go back where they were
// getFiledHashes(adapter, doneDir?) -> fingerprints of every intake already filed: read from the one small list
// filed-fingerprints.json in the done folder (keep-filed-fingerprints), never from the filed screenshots; a missing
// list is built once. A filing adds its fingerprint (of the ORIGINAL text, before any review edit) the moment its
// note is written, before the intake moves; undo removes it.
// Desktop can pass an outside inbox (pick-up-icloud-screenshots: the iCloud Shortcuts folder):
// bringInShots(adapter, outside) reads its intakes too, moves them to the done folder beside it, and
// undoLastFiling(adapter, trash, outside) puts them back.
// Sensitive numbers are removed (remove-personal-numbers) from the text BEFORE the title is taken and the note is
// written.
// bringInShots(adapter, outside, review?): with a review step, each new shot waits for the user's answer (file, with
// the text perhaps corrected, skip: it stays where it is, trash: no note, it moves to done\shots\trash\YYYYMM\ and
// result.trashed counts it, or pause: stop the round, the rest wait for next time and the result says isPaused);
// session.only = one fingerprint: just that record is looked at (the review card files one at a time; nothing else in
// the inbox is touched). Voice notes are filed kept, like screenshots.
// countPendingShots(adapter, outside) -> how many new ones wait, a look only.
// listInboxLife(adapter, outside) -> { names, reasons } for the sign-of-life line (inbox-record/sign-of-life.ts).
const { INBOX_DIR: SHOTS_DIR } = require('../inbox-record/inbox-record.ts');
const { readInbox: readShotIntakes, getReadNames } = require('../inbox-record/read-inbox.ts');
const { REASONS } = require('../inbox-record/waiting-reasons.ts');
const { SHOT_KINDS } = require('../guess-screenshot-kind/guess-screenshot-kind.ts');
const { removePii } = require('../remove-personal-numbers/remove-personal-numbers.ts');
const { checkShotText } = require('../spot-garbled-text/spot-garbled-text.ts');
const { getFiledFingerprints, addFiledFingerprint } = require('../keep-filed-fingerprints/keep-filed-fingerprints.ts');
const {
  makeFolder,
  getFreePath,
  getStampParts,
  getFolderOf,
  getDonePath,
  DONE_SHOTS_DIR
} = require('./adapter-files.ts');
const { makeFilingUndone, readUndoStack, writeUndoStack } = require('./undo-filing.ts');
const { makeLinkFiling } = require('./file-link-filing.ts');
const { getIsMedia, getMediaNoteText } = require('./media-notes.ts');
const { INTAKE_BY_KIND, LINK_KINDS } = require('../intake-types/intake-types.ts');
const { getIsEngineKind } = require('../engine-handover-kinds/engine-handover-kinds.ts');
const { makeKindNotes, findPeople } = require('./file-kind-notes.ts');
const { getCleanTags, getTopicsOf, getTagShapeLines } = require('../tag-shape/tag-shape.ts');
const { getOnlyRecord, getReviewParts } = require('./shot-session.ts');
const { setAsideSeen, setAsideBlank, getPassedOver } = require('./set-aside-intakes.ts');
const { FOLDER_DEFAULTS } = require('../folder-names/folder-names.ts');
const { getIntakeDirs } = require('../intake-types/intake-types.ts');

const SCREENSHOTS_DIR = FOLDER_DEFAULTS.screenshots;
const TITLE_LIMIT = 60;
const getIsLink = (shot: { type?: string }): boolean => LINK_KINDS.includes(String(shot.type));
const FILE_NAME_UNSAFE = /[\\/:*?"<>|#^[\]]/g;

type ShotsAdapter = any;
interface Move {
  from: string;
  to: string;
}
/** One filing, as kept for undo. */
interface Filing {
  notePath: string;
  intake: Move;
  picture?: Move;
  /** a clip's mp4 (picture is its poster) */
  video?: Move;
  videoDone?: string;
  /** from an inbox outside the vault: intake moves are on that side; picture.to is the vault copy */
  /** pictureDone: where the outside picture original is kept */
  isOutside?: boolean;
  pictureDone?: string;
  /** the file handed to the note engine's inbox for this filing (taken back on undo while it is still there) */
  engineFile?: string;
  /** a shared link: the vault files it made (trashed on undo); when it only added words, the text before */
  linkMade?: { madePaths: string[]; edited?: { path: string; before: string } };
  /** the original text's fingerprint, kept in the done folder's list while the filing stands */
  fingerprint?: string;
  /** the notes a kind made beside the screenshot (an event, a person, a project, tasks): taken back with it */
  kindNotes?: { created: string[]; edited: { path: string; before: string; after: string; line: string }[] };
}
/** Where intakes are read from and kept once dealt with: the vault's own _phone-inbox, or a folder outside it. */
interface Inbox {
  adapter: ShotsAdapter;
  shotsDir: string;
  doneDir: string;
  isOutside: boolean;
}
const OUTSIDE_UNREACHABLE = 'The screenshots folder could not be reached, so this one was left as it is.';

function getShotTitle(body: string, taken: string, type: string = 'shot'): string {
  const firstLine = String(body || '')
    .split('\n')
    .map((line) => line.replace(FILE_NAME_UNSAFE, '').replace(/\s+/g, ' ').trim())
    .find((line) => line.length > 0);
  if (firstLine) return firstLine.slice(0, TITLE_LIMIT).trim();
  const { hour, minute } = getStampParts(taken);
  return `${(INTAKE_BY_KIND[type] || INTAKE_BY_KIND.shot).titleWord} ${hour}-${minute}`;
}

function getNoteText(shot: any, picturePath: string | undefined, madeLinks: string[] = []): string {
  const { year, month, day, hour, minute } = getStampParts(shot.taken);
  const frontmatter =
    shot.type === 'voice'
      ? ['type: voice', `taken: ${year}-${month}-${day}T${hour}:${minute}`, 'source: phone', 'status: kept']
      : [
          'type: screenshot',
          `taken: ${year}-${month}-${day}T${hour}:${minute}`,
          `kept: ${shot.kept}`,
          'source: phone',
          'text-by: iphone',
          // File it is Keep: the scroll takes only kept screenshots, so no second Keep is needed
          'status: kept'
        ];
  // the kind is also a tag (#music...) so tag search finds it; "other" is no tag. Typed tags join it, lower-cased, no
  // repeats. One tag shape on every note: kind (other when none), topics (no kind words), tags-by (see tag-shape).
  const kind = SHOT_KINDS.includes(shot.kind) ? shot.kind : 'other';
  const typed = getCleanTags(shot.tags);
  const tags = [...new Set([...(kind !== 'other' ? [kind] : []), ...typed])];
  const tagLine = tags.length ? [`tags: [${tags.join(', ')}]`] : [];
  const shape = getTagShapeLines({ kind, topics: getTopicsOf(typed), tagsBy: shot.tagsBy });
  frontmatter.splice(1, 0, shape[0], ...tagLine, shape[1], shape[2]);
  // made: the notes this screenshot became (see file-kind-notes); Keep makes none again while it is there
  const made = madeLinks.length ? [`made: [${madeLinks.map((link) => `"${link}"`).join(', ')}]`] : [];
  const lines = ['---', ...frontmatter, ...made, '---'];
  if (picturePath) lines.push(`![[${picturePath}]]`, '');
  if (shot.note) lines.push(shot.note, '');
  lines.push('## Text', shot.body);
  return lines.join('\n') + '\n';
}

const getBaseOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

/** The picture goes into the vault; from an outside inbox it is copied there and its original is kept in done\. */
async function makeVaultFile(job: { adapter: ShotsAdapter; shot: any; inbox: Inbox; from: string; to: string }) {
  const { adapter, shot, inbox, from, to } = job;
  await makeFolder(adapter, getFolderOf(to));
  if (!inbox.isOutside) {
    await adapter.rename(from, to);
    return { move: { from, to } };
  }
  await adapter.writeBinary(to, await inbox.adapter.readBinary(from));
  const done = getDonePath(from, shot.taken, inbox.doneDir);
  await makeFolder(inbox.adapter, getFolderOf(done));
  await inbox.adapter.rename(from, done);
  return { move: { from, to }, done };
}

/** The picture (a clip's poster too) and a clip's mp4 go into the vault. */
async function makeVaultMedia(job: {
  adapter: ShotsAdapter;
  shot: any;
  inbox: Inbox;
  picturePath: string;
  videoPath?: string;
}) {
  const { adapter, shot, inbox, picturePath, videoPath } = job;
  const picture = await makeVaultFile({ adapter, shot, inbox, from: shot.picture, to: picturePath });
  const filed: Partial<Filing> = { picture: picture.move };
  if (picture.done) filed.pictureDone = picture.done;
  if (videoPath && shot.video) {
    const video = await makeVaultFile({ adapter, shot, inbox, from: shot.video, to: videoPath });
    filed.video = video.move;
    if (video.done) filed.videoDone = video.done;
  }
  return filed;
}

/** A kind that names a real thing (event, person, project, to-do) also makes it; the screenshot says what it became. */
async function makeNotesOfKind(
  adapter: ShotsAdapter,
  job: { shot: any; notePath: string; picturePath: string | undefined; filing: Filing; folders?: unknown }
): Promise<void> {
  const { shot, notePath, picturePath, filing, folders } = job;
  const made = await makeKindNotes(adapter, { shot, notePath, folders });
  if (!made) return;
  filing.kindNotes = made.record;
  if (made.links.length) await adapter.write(notePath, getNoteText(shot, picturePath, made.links));
}

/** onNote(filing) runs once the note and its fingerprint are written: the later moves update the same filing. */
async function makeNoteFromShot(
  adapter: ShotsAdapter,
  job: { rawShot: any; inbox: Inbox; onNote?: (filing: Filing) => Promise<void>; folders?: unknown }
): Promise<Filing> {
  const { rawShot, inbox, onNote, folders } = job;
  const shot = { ...rawShot, body: removePii(rawShot.body) };
  const { year, month, day } = getStampParts(shot.taken);
  const title = getShotTitle(shot.body, shot.taken, shot.type);
  const isMedia = getIsMedia(shot);
  const row = INTAKE_BY_KIND[shot.type] || INTAKE_BY_KIND.shot;
  const { notesDir, mediaDir, picturesDir } = getIntakeDirs(shot.type, folders);
  // a photo's jpg goes by month, a clip's files sit together (the mp4 and its poster share a stamp)
  const mediaFolder = row.mediaByMonth ? `${mediaDir}/${year}-${month}` : mediaDir;
  const picturePath = shot.picture
    ? `${isMedia ? mediaFolder : `${picturesDir}/${year}-${month}`}/${shot.taken}.jpg`
    : undefined;
  const videoPath = shot.video ? `${mediaFolder}/${shot.taken}.mp4` : undefined;
  await makeFolder(adapter, notesDir);
  const stem = `${year}-${month}-${day} ${title}`;
  const notePath = await getFreePath(adapter, { folder: notesDir, stem, extension: 'md' });
  const intakeDone = getDonePath(shot.path, shot.taken, inbox.doneDir);
  const filing: Filing = { notePath, intake: { from: shot.path, to: intakeDone } };
  if (inbox.isOutside) filing.isOutside = true;
  await adapter.write(
    notePath,
    isMedia && picturePath ? getMediaNoteText(shot, picturePath, videoPath) : getNoteText(shot, picturePath)
  );
  // from here on a repeat is recognised, even if the moves below fail; rawShot.hash is of the original text
  filing.fingerprint = rawShot.hash;
  await addFiledFingerprint(inbox.adapter, inbox.doneDir, rawShot.hash);
  if (onNote) await onNote(filing);
  await makeNotesOfKind(adapter, { shot, notePath, picturePath, filing, folders });
  if (picturePath) Object.assign(filing, await makeVaultMedia({ adapter, shot, inbox, picturePath, videoPath }));
  await makeFolder(inbox.adapter, getFolderOf(intakeDone));
  await inbox.adapter.rename(shot.path, intakeDone);
  return filing;
}

/** Every intake already dealt with, as fingerprints (the done folder's list; see keep-filed-fingerprints). */
const getFiledHashes = (adapter: ShotsAdapter, doneDir: string = DONE_SHOTS_DIR): Promise<string[]> =>
  getFiledFingerprints(adapter, doneDir);

/** The vault's own inbox, plus the outside one when there is one (a missing outside folder simply has nothing). */
function getInboxes(adapter: ShotsAdapter, outside?: Omit<Inbox, 'isOutside'>): Inbox[] {
  const own: Inbox = { adapter, shotsDir: SHOTS_DIR, doneDir: DONE_SHOTS_DIR, isOutside: false };
  return outside ? [own, { ...outside, isOutside: true }] : [own];
}

/** What each inbox holds right now (new, waiting, repeats); a hash is claimed by the first inbox that has it. */
async function readInboxes(adapter: ShotsAdapter, outside?: Omit<Inbox, 'isOutside'>) {
  const known: string[] = [];
  const inboxes = getInboxes(adapter, outside);
  for (const inbox of inboxes) known.push(...(await getFiledHashes(inbox.adapter, inbox.doneDir)));
  const filed = [...known];
  const reads = [];
  for (const inbox of inboxes) {
    const read = await readShotIntakes(inbox.adapter, known, inbox.shotsDir);
    known.push(...read.ready.map((shot: any) => shot.hash));
    reads.push({ inbox, read });
  }
  return { reads, filedBefore: new Set(filed) };
}

/** How many new screenshots wait (a look only: nothing is moved or written). */
async function countPendingShots(adapter: ShotsAdapter, outside?: Omit<Inbox, 'isOutside'>): Promise<number> {
  const { reads } = await readInboxes(adapter, outside);
  return reads.reduce((total, { read }) => total + read.ready.length, 0);
}

/** The new screenshots that wait, oldest first, text cleaned (a look only: nothing is moved or written). */
async function listPendingShots(adapter: ShotsAdapter, outside?: Omit<Inbox, 'isOutside'>): Promise<any[]> {
  const { reads } = await readInboxes(adapter, outside);
  const ready = reads.flatMap(({ read }) => read.ready);
  return ready
    .map((shot: any) => ({ ...shot, body: removePii(shot.body) }))
    .sort((older: any, newer: any) => String(older.taken).localeCompare(String(newer.taken)));
}

/** What the sign-of-life line needs: every record name in the inboxes (ready, waiting, repeats, blank, later) and each
 * waiting record's reason (a look only: nothing is moved or written). */
async function listInboxLife(adapter: ShotsAdapter, outside?: Omit<Inbox, 'isOutside'>) {
  const { reads } = await readInboxes(adapter, outside);
  return {
    names: reads.flatMap(({ read }) => getReadNames(read)),
    reasons: reads.flatMap(({ read }) => read.reasons)
  };
}

/** The review step: called with each new shot (its text already cleaned), its garble verdict and its place in the
 * round; it answers { action: 'file', body } (body = the text to file, perhaps corrected) or { action: 'skip' }. */
type ShotReview = (
  shot: any,
  garble: { isGarbled: boolean; reason: string },
  place: { position: number; total: number; guess?: Promise<string | null> | null }
) => Promise<
  | {
      action: 'file';
      body: string;
      kind?: string;
      tags?: string[];
      name?: string;
      pick?: string;
      tagsBy?: 'you' | 'model';
    }
  | { action: 'skip' }
  | { action: 'trash' }
  | { action: 'pause' }
>;

/** What the review step may be told about a kind guess: the guesser's own start/get (see guess-screenshot-kind). */
interface KindGuesser {
  start: (key: string, text: string) => void;
  get: (key: string, text: string) => Promise<string | null>;
}
const GUESS_AHEAD = 2;

/** Starts guessing this shot and the next ones, on the cleaned text; a broken guesser just means no guesses. */
function startKindGuesses(guesser: KindGuesser | undefined, ready: any[], from: number): void {
  if (!guesser) return;
  for (const shot of ready.slice(from, from + GUESS_AHEAD)) {
    if (getIsMedia(shot) || getIsLink(shot)) continue;
    try {
      guesser.start(shot.hash, removePii(shot.body));
    } catch (error) {
      return;
    }
  }
}

/** The kind guess for this shot, on the cleaned text; null when there is no guesser or it fails (no guess). */
async function getKindGuess(guesser: KindGuesser | undefined, shot: any): Promise<string | null> {
  if (!guesser) return null;
  try {
    return await guesser.get(shot.hash, removePii(shot.body));
  } catch (error) {
    return null;
  }
}

/** Hands a filed note to the note engine (see hand-notes-to-engine); { send } is all this needs. */
interface EngineHandOver {
  send: (note: { name: string; text: string }) => Promise<string | null>;
}

/** The third argument of bringInShots: the review step alone, or with the kind guesser and the engine hand-over. */
type ShotSession =
  | ShotReview
  | {
      review?: ShotReview;
      guesser?: KindGuesser;
      handOver?: EngineHandOver;
      linkFetchers?: any;
      only?: string;
      folders?: unknown;
    };

/**
 * The same cleaned text as the note, as <stamp>-screenshot.md or <stamp>-voice.md in the engine's inbox; only for a
 * kind the engine gets (engine-handover-kinds), and not for an old one (from: backlog): Keep hands that over.
 */
async function makeEngineCopy(handOver: EngineHandOver | undefined, shot: any): Promise<string | undefined> {
  if (!handOver || !getIsEngineKind(shot.kind)) return undefined;
  const name = `${shot.taken}-${(INTAKE_BY_KIND[shot.type] || {}).noteEnding || 'screenshot'}.md`;
  try {
    return (await handOver.send({ name, text: removePii(shot.body) })) || undefined;
  } catch (error) {
    return undefined; // never blocks filing: the note is made, the engine just does not get it
  }
}

type FilingJob = {
  shot: any;
  inbox: Inbox;
  handOver: EngineHandOver | undefined;
  fetchers?: any;
  folders?: unknown;
  onNote?: (filing: Filing) => Promise<void>;
};

/** The note, its moves, and the copy for the note engine: one filing (one undo step). */
async function makeFiling(adapter: ShotsAdapter, job: FilingJob): Promise<Filing> {
  // a shared link asks the site first (see file-link-filing); the others are made from the intake as it is
  const filing: Filing = getIsLink(job.shot)
    ? await makeLinkFiling(adapter, { ...job.shot, body: removePii(job.shot.body) }, job)
    : await makeNoteFromShot(adapter, {
        rawShot: job.shot,
        inbox: job.inbox,
        onNote: job.onNote,
        folders: job.folders
      });
  const engineFile = await makeEngineCopy(job.handOver, job.shot);
  if (engineFile) filing.engineFile = engineFile;
  return filing;
}

/** makeFiling; a shared link that cannot be reached now (no network) is null: its intake stays for next time. */
async function getLinkSafeFiling(adapter: ShotsAdapter, job: FilingJob): Promise<Filing | null> {
  if (!getIsLink(job.shot)) return makeFiling(adapter, job);
  try {
    return await makeFiling(adapter, job);
  } catch (error) {
    console.warn('Loom Personal: could not file a shared link yet', error);
    return null;
  }
}

/** What the review step says about one shot (undefined: no review step, or nothing to sort: a photo, clip or link is
 * filed as it came, its words stay as written). The kind guesses for this shot and the next ones start first. */
async function getReviewAnswer(
  session: { review?: ShotReview; guesser?: KindGuesser },
  job: { found: any; allReady: any[]; position: number; total: number }
) {
  const { review, guesser } = session;
  const { found, allReady, position, total } = job;
  const cleaned = { ...found, body: removePii(found.body) };
  startKindGuesses(guesser, allReady, position - 1);
  if (!review || getIsMedia(found) || getIsLink(found)) return undefined;
  return review(cleaned, checkShotText(cleaned.body), { position, total, guess: getKindGuess(guesser, found) });
}

/** The shot as the user answered it (text, kind, tags, name), or as it came. An answer is `tags-by: you` unless it
 * says `tagsBy: 'model'` (an untouched Sort-page row); a shot filed as it came is the model's. */
const getAnsweredShot = (found: any, answer: any): any =>
  answer && answer.action === 'file'
    ? {
        ...found,
        body: answer.body,
        kind: answer.kind,
        tags: answer.tags,
        name: answer.name,
        pick: answer.pick,
        tagsBy: answer.tagsBy === 'model' ? 'model' : 'you'
      }
    : found;

/** The filing, on the undo stack from the moment its note exists: a failure part-way still leaves it undoable. */
async function makeFilingOnStack(adapter: ShotsAdapter, stack: Filing[], job: FilingJob): Promise<Filing | null> {
  let isEarly = false;
  const onNote = async (made: Filing) => {
    isEarly = true;
    stack.push(made);
  };
  let filing: Filing | null = null;
  try {
    filing = await getLinkSafeFiling(adapter, { ...job, onNote });
    if (filing && !isEarly) stack.push(filing);
  } finally {
    // saved at once: a round that stops half way can still take back what it filed
    if (isEarly || filing) await writeUndoStack(adapter, stack);
  }
  return filing;
}

/** What a round of bringInShots tells: the notes filed, the intakes waiting (and why), repeats, blanks, trashed. */
function getEmptyResult() {
  return {
    filed: [] as { notePath: string; title: string }[],
    waiting: [] as string[],
    reasons: [] as { name: string; reason: string }[],
    seen: [] as string[],
    isPaused: false,
    blank: 0,
    trashed: 0
  };
}

async function bringInShots(adapter: ShotsAdapter, outside?: Omit<Inbox, 'isOutside'>, session?: ShotSession) {
  const { review, guesser, handOver, linkFetchers, only, folders } = getReviewParts(session);
  const { reads, filedBefore } = await readInboxes(adapter, outside);
  const total = reads.reduce((sum, { read }) => sum + read.ready.length, 0);
  const result = getEmptyResult();
  const { filed } = result;
  const setOffline = (name: string) => {
    result.waiting.push(name);
    result.reasons.push({ name, reason: REASONS.offline });
  };
  const stack = await readUndoStack(adapter);
  const allReady = reads.flatMap(({ read }) => read.ready);
  let position = 0;
  // (the review card files one record: `only` is its fingerprint, the rest of the inbox is left alone)
  for (const { inbox, read } of getOnlyRecord(reads, only)) {
    result.blank += await setAsideBlank(inbox, read.blank);
    for (const found of read.ready) {
      position++;
      // a shared link needs the PC's network: without fetchers (a phone) it waits for the PC
      if (getIsLink(found) && !linkFetchers) {
        setOffline(found.name);
        continue;
      }
      const answer = await getReviewAnswer({ review, guesser }, { found, allReady, position, total });
      if (answer && answer.action === 'pause') {
        result.isPaused = true;
        break;
      }
      const trashed = await getPassedOver(answer, { inbox, found, filedBefore });
      if (trashed !== null) {
        result.trashed += trashed;
        continue;
      }
      const shot = getAnsweredShot(found, answer);
      const filing = await makeFilingOnStack(adapter, stack, {
        shot,
        inbox,
        handOver,
        fetchers: linkFetchers,
        folders
      });
      if (!filing) {
        setOffline(found.name); // only a shared link gives no filing: its fetch failed
        continue;
      }
      filedBefore.add(found.hash);
      filed.push({ notePath: filing.notePath, title: getBaseOf(filing.notePath) });
    }
    await setAsideSeen(inbox, read.seen, filedBefore);
    result.waiting.push(...read.waiting);
    result.reasons.push(...read.reasons);
    result.seen.push(...read.seen);
    if (result.isPaused) break;
  }
  return result;
}

async function undoLastFiling(
  adapter: ShotsAdapter,
  trash: (path: string) => Promise<unknown>,
  outside?: Omit<Inbox, 'isOutside'>
): Promise<{ isDone: boolean; error?: string; engineFile?: string }> {
  const stack = await readUndoStack(adapter);
  const last = stack[stack.length - 1];
  if (!last) return { isDone: false, error: 'No screenshot to take back.' };
  if (last.isOutside && !outside) return { isDone: false, error: OUTSIDE_UNREACHABLE };
  stack.pop();
  await makeFilingUndone({ adapter, trash, outside }, last);
  await writeUndoStack(adapter, stack);
  return { isDone: true, engineFile: last.engineFile };
}

if (typeof module !== 'undefined')
  module.exports = {
    SCREENSHOTS_DIR,
    getShotTitle,
    bringInShots,
    countPendingShots,
    listPendingShots,
    listInboxLife,
    undoLastFiling,
    getFiledHashes,
    findPeople
  };
