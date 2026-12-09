// caps: notes-write
// Puts one filing back (the undo step of file-screenshot-notes): the note and any vault picture are trashed (an inbox
// outside the vault) or moved back (in the vault); a shared link that only added words to a note gets its old text
// back; the intake returns to where it was and its fingerprint is forgotten.
// makeFilingUndone({ adapter, trash, outside }, filing)
// readUndoStack(adapter) / writeUndoStack(adapter, stack): the last ten filings in
// done\shots\last-filing.json; a history
// that is garbage is copied to last-filing.bad.json (or .bad-2.json ... when one exists) before the next write;
// one that cannot be read right now (busy) is left alone; the round's filings are held for the next good read.
// Tested in Node (test/file-screenshot-notes/undo-filing.test.js, and through undoLastFiling's tests).
const { parseShotIntake, getParsedHash } = require('../read-phone-screenshots/read-phone-screenshots.ts');
const { removeFiledFingerprint } = require('../keep-filed-fingerprints/keep-filed-fingerprints.ts');
const { undoKindNotes } = require('./file-kind-notes.ts');
const { getFolderOf, makeFolder, DONE_SHOTS_DIR } = require('./adapter-files.ts');

const UNDO_FILE = `${DONE_SHOTS_DIR}/last-filing.json`;
const UNDO_BAD_FILE = `${DONE_SHOTS_DIR}/last-filing.bad.json`;
const UNDO_KEEP = 10;

type UndoAdapter = any;
type Trash = (path: string) => Promise<unknown>;
interface Move {
  from: string;
  to: string;
}

/** One vault file (a picture or a clip's mp4) goes back: trashed when it came from outside, else moved back. */
async function makeMoveUndone(
  parts: { adapter: UndoAdapter; side: UndoAdapter; trash: Trash; isOutside: boolean },
  move: Move | undefined,
  done: string | undefined
): Promise<void> {
  if (!move) return;
  const { adapter, side, trash, isOutside } = parts;
  if (await adapter.exists(move.to)) {
    if (isOutside) await trash(move.to);
    else await adapter.rename(move.to, move.from);
  }
  if (done && (await side.exists(done))) await side.rename(done, move.from);
}

/** A shared link: its note is trashed (or, when it only added words to a note, the old text goes back) and so are
 * the thumbnail and other files it made. */
async function makeLinkUndone(adapter: UndoAdapter, trash: Trash, last: any): Promise<void> {
  const { edited, madePaths } = last.linkMade;
  if (edited) await adapter.write(edited.path, edited.before);
  else if (await adapter.exists(last.notePath)) await trash(last.notePath);
  for (const made of madePaths) if (made !== last.notePath && (await adapter.exists(made))) await trash(made);
}

/** For a filing made before fingerprints were kept: the fingerprint of its intake, read where it was put back. */
async function getRestoredFingerprint(side: UndoAdapter, intakePath: string): Promise<string | undefined> {
  if (!(await side.exists(intakePath))) return undefined;
  const parsed = parseShotIntake(String(await side.read(intakePath)));
  if (parsed.status !== 'ready') return undefined;
  return getParsedHash(parsed);
}

async function makeFilingUndone(vault: { adapter: UndoAdapter; trash: Trash; outside?: any }, last: any) {
  const { adapter, trash, outside } = vault;
  const side = last.isOutside ? outside.adapter : adapter;
  if (last.linkMade) await makeLinkUndone(adapter, trash, last);
  else if (await adapter.exists(last.notePath)) await trash(last.notePath);
  if (last.kindNotes) await undoKindNotes({ adapter, trash }, last.kindNotes);
  const parts = { adapter, side, trash, isOutside: !!last.isOutside };
  await makeMoveUndone(parts, last.picture, last.pictureDone);
  await makeMoveUndone(parts, last.video, last.videoDone);
  if (await side.exists(last.intake.to)) await side.rename(last.intake.to, last.intake.from);
  const fingerprint = last.fingerprint || (await getRestoredFingerprint(side, last.intake.from));
  if (fingerprint) await removeFiledFingerprint(side, getFolderOf(getFolderOf(last.intake.to)), fingerprint);
}

/** Entries filed while the history could not be read, per adapter; they wait here until a read works. */
const heldHistory = new WeakMap<object, any[]>();
/** What a list was made from, kept per list (the array a read returns): whether its read worked and which held entries
 * it took in. Another caller's read cannot change it. */
const listOrigin = new WeakMap<any[], { isGood: boolean; taken: any[]; sent: any[] }>();
const getHeld = (adapter: UndoAdapter): any[] => heldHistory.get(adapter) || [];

/** The first free name for a bad copy: last-filing.bad.json, then last-filing.bad-2.json, -3 ... */
async function getFreeBadFile(adapter: UndoAdapter): Promise<string> {
  let name = UNDO_BAD_FILE;
  for (let count = 2; await adapter.exists(name); count++)
    name = UNDO_BAD_FILE.replace('.bad.json', `.bad-${count}.json`);
  return name;
}

/** Garbage in the history file: kept under a free name (an earlier bad copy stays), the list starts new. */
async function keepBadHistory(adapter: UndoAdapter, text: string, error: unknown): Promise<void> {
  const name = await getFreeBadFile(adapter);
  console.warn(`Loom Personal: the undo history is unreadable; kept as ${name}`, error);
  await adapter.write(name, text);
}

/** A list that remembers where it came from: a good read (the file's entries and the held ones) or a blocked one. */
function makeList(adapter: UndoAdapter, fromFile: any[], isGood: boolean): any[] {
  const taken = [...getHeld(adapter)];
  const list = [...fromFile, ...taken];
  listOrigin.set(list, { isGood, taken, sent: [] });
  return list;
}

/** The history list. A file that cannot be read right now (busy, locked) never throws out of a filing round and is not
 * overwritten: the list holds only what is waiting, and what is written to it waits for the next good read. */
async function readUndoStack(adapter: UndoAdapter): Promise<any[]> {
  let text: string | undefined;
  try {
    if (await adapter.exists(UNDO_FILE)) text = await adapter.read(UNDO_FILE);
  } catch (error) {
    console.warn('Loom Personal: the undo history could not be read now; filings are held until it can', error);
    return makeList(adapter, [], false);
  }
  let fromFile: any[] = [];
  if (text !== undefined) {
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) throw new Error('the undo history is not a list');
      fromFile = parsed;
    } catch (error) {
      try {
        await keepBadHistory(adapter, text, error);
      } catch (saveError) {
        console.warn('Loom Personal: the bad undo history could not be kept now; filings are held', saveError);
        return makeList(adapter, [], false);
      }
    }
  }
  return makeList(adapter, fromFile, true);
}

async function writeUndoStack(adapter: UndoAdapter, stack: any[]): Promise<void> {
  const origin = listOrigin.get(stack) || { isGood: true, taken: [], sent: [] };
  const held = getHeld(adapter);
  if (!origin.isGood) {
    // held: what others held since, what this list took in or sent and still has; plus what it adds now (once)
    const mine = [...origin.taken, ...origin.sent];
    const added = stack.filter((entry) => !mine.includes(entry));
    heldHistory.set(adapter, [...held.filter((entry) => !mine.includes(entry) || stack.includes(entry)), ...added]);
    origin.sent.push(...added);
    return;
  }
  await makeFolder(adapter, DONE_SHOTS_DIR);
  await adapter.write(UNDO_FILE, JSON.stringify(stack.slice(-UNDO_KEEP)));
  heldHistory.set(
    adapter,
    held.filter((entry) => !origin.taken.includes(entry))
  );
}

if (typeof module !== 'undefined') module.exports = { makeFilingUndone, readUndoStack, writeUndoStack };
