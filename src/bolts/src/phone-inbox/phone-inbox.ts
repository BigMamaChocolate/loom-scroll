// caps: notes-write
// The phone's door to Tucker's hub. A phone has no Node fs and no folder beside the vault, so a parked thought is
// written INSIDE the vault, in _phone-inbox\, through app.vault.adapter (works on phone and PC). Git carries it to the
// PC, where movePhoneInbox moves each record into the hub's inbox (same record format: <stamp>-<source>[-n].md, the
// words and a closing newline) and files the original under _phone-inbox\done\. Nothing is ever deleted.
// addPhoneCapture(adapter, text, now?, source?) -> { path, name }
// listPhoneCaptures(adapter) -> the captures still waiting
// (S16: the phone shows them on the page at once). A capture may carry the Shortcut's place, song, focus and event
// (capture-record.js).
// movePhoneInbox(adapter, hub) -> { moved: names, waiting: names }; hub = { exists(name), write(name, text) }, each
// either plain or async (the PC supplies the Node side; this file never touches fs). A record's original moves to done\
// only after the write finished, so a failed write loses nothing. A record whose write fails is listed in `waiting`
// (it stays in _phone-inbox\) and the records after it are still moved.
// setPhoneCaptureLabel(adapter, path, { label, isDone }) -> { ok } | { ok: false, error }: the label picked on the
// phone
// is saved in the capture's own file (never the page); the PC applies it when it folds the capture in.
// setPhoneCaptureText(adapter, path, text) -> { ok } | { ok: false, error }: the same for the words (an edit on the
// phone): only the words change; the context, label and tick stay.
// movePhoneRecord(adapter, hub, path): that for ONE record; throws when it cannot.
// A file that does not end in a newline is still being delivered by git: it waits for the next pass.

const { formatCaptureRecord, parseCaptureRecord } = require('./capture-record.js');
const {
  addCaptureSubBullet,
  replaceCaptureWords,
  replaceCapturePoint,
  insertCapturePoint,
  splitCaptureThought
} = require('./capture-sub-bullets.ts');
const { getInsertPlace } = require('../bullet-tree/sub-point-ops.js');
const { compareCaptureFiles } = require('./capture-order.ts');

const PHONE_INBOX_DIR = '_phone-inbox';
const PHONE_DONE_DIR = PHONE_INBOX_DIR + '/done';
const PHONE_SOURCE = 'phone';
const FIRST_COPY = 2; // the first suffix: name-2.md
const STAMP_DIGITS = 2; // month, day, hour, minute, second are written with two digits

/** Obsidian's vault adapter, as far as these helpers use it. */
type PhoneAdapter = any;
interface PendingCapture {
  name: string;
  path: string;
  text: string;
  context: Record<string, string>;
  time: Date;
  label?: string; // the label picked on the phone (a tag), when there is one
  isDone?: boolean; // a Todo's ticked state, when saved
}
interface CaptureMark {
  label: string | null;
  isDone: boolean | null;
}
interface PhoneHub {
  exists: (name: string) => boolean | Promise<boolean>;
  write: (name: string, text: string) => void | Promise<void>;
  // optional: lets a repeat drain spot a copy it already wrote
  read?: (name: string) => string | undefined | Promise<string | undefined>;
}

/** A date as YYYYMMDD-HHMMSS in local time, the stamp in capture file names (the hub's own shape). */
function getPhoneStamp(date: Date): string {
  const getTwoDigits = (count: number) => String(count).padStart(STAMP_DIGITS, '0');
  const day = `${date.getFullYear()}${getTwoDigits(date.getMonth() + 1)}${getTwoDigits(date.getDate())}`;
  return `${day}-${getTwoDigits(date.getHours())}${getTwoDigits(date.getMinutes())}${getTwoDigits(date.getSeconds())}`;
}

/** The first name `stamp-source[-n].md` that `isTaken` does not report. */
async function getFreePhoneName(stamp: string, source: string, isTaken: (name: string) => Promise<boolean> | boolean) {
  let name = `${stamp}-${source}.md`;
  let attempt = FIRST_COPY;
  while (await isTaken(name)) name = `${stamp}-${source}-${attempt++}.md`;
  return name;
}

/** The file's own name, or `name-n.md` when that is taken (a record keeps its name on its way through). */
async function getFreeCopyName(baseName: string, isTaken: (name: string) => Promise<boolean> | boolean) {
  const stem = baseName.replace(/\.md$/, '');
  let name = baseName;
  let attempt = FIRST_COPY;
  while (await isTaken(name)) name = `${stem}-${attempt++}.md`;
  return name;
}

/** Write a .tmp then rename, so git never carries half a file. */
async function writePhoneAtomic(adapter: PhoneAdapter, file: string, text: string): Promise<void> {
  await adapter.write(file + '.tmp', text);
  await adapter.rename(file + '.tmp', file);
}

/** Writes one capture into _phone-inbox\. `context` (place, song, focus, event) is the Shortcut's; a plain capture is
 * the words and a newline (capture-record.js has the file format). */
async function addPhoneCapture(
  adapter: PhoneAdapter,
  text: string,
  options: { now?: Date; source?: string; context?: Record<string, string> } = {}
): Promise<{ path: string; name: string }> {
  const { now = new Date(), source = PHONE_SOURCE, context = {} } = options;
  const words = String(text || '').trim();
  if (!words) throw new Error('Write something to park first.');
  if (!(await adapter.exists(PHONE_INBOX_DIR))) await adapter.mkdir(PHONE_INBOX_DIR);
  const cleanSource = String(source).replace(/[^A-Za-z0-9-]/g, '') || PHONE_SOURCE;
  const name = await getFreePhoneName(getPhoneStamp(now), cleanSource, (candidate) =>
    adapter.exists(`${PHONE_INBOX_DIR}/${candidate}`)
  );
  const path = `${PHONE_INBOX_DIR}/${name}`;
  await writePhoneAtomic(adapter, path, formatCaptureRecord(words, context));
  return { path, name };
}

/** Saves the label picked on the phone (and a Todo's ticked state) in the waiting capture's own file; the words and the
 * Shortcut's context stay. null label = "No label": the lines go. Never touches the Scratch page. A capture the PC
 * already moved, or one still arriving, is refused. */
async function setPhoneCaptureLabel(
  adapter: PhoneAdapter,
  path: string,
  mark: CaptureMark
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    if (!(await adapter.exists(path))) return { ok: false, error: 'That thought has moved to the page already' };
    const raw = String(await adapter.read(path)).replace(/\r\n/g, '\n');
    if (!raw.endsWith('\n')) return { ok: false, error: 'That thought is still arriving' };
    const record = parseCaptureRecord(raw);
    // (written in place: Obsidian's rename fails onto an existing file; a half-written file has no closing newline, so
    // listPhoneCaptures and the drain leave it for the next pass)
    await adapter.write(path, formatCaptureRecord(record.text, record.context, mark));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Saves edited words in the waiting capture's own file; the Shortcut's context, the label and the tick stay as they
 * were. Never touches the Scratch page. Empty words, a capture the PC already moved, or one still arriving: refused,
 * nothing written. */
async function setPhoneCaptureText(
  adapter: PhoneAdapter,
  path: string,
  text: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const words = String(text || '').trim();
    if (!words) return { ok: false, error: 'Write something first' };
    if (!(await adapter.exists(path))) return { ok: false, error: 'That thought has moved to the page already' };
    const raw = String(await adapter.read(path)).replace(/\r\n/g, '\n');
    if (!raw.endsWith('\n')) return { ok: false, error: 'That thought is still arriving' };
    const record = parseCaptureRecord(raw);
    const mark = { label: record.label ?? null, isDone: record.isDone ?? null };
    // (the sub-bullets typed under it stay: only the top words change)
    await adapter.write(path, formatCaptureRecord(replaceCaptureWords(record.text, words), record.context, mark));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Saves a sub-bullet under a waiting capture, in the capture's own file (as the page's bullet lines, so folding the
 * capture in keeps it with its thought). The context, label and tick stay. Blank words, a capture the PC already
 * moved, or one still arriving: refused, nothing written. */
async function addPhoneCaptureSubBullet(
  adapter: PhoneAdapter,
  path: string,
  entry: { text: string; depth: number }
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    if (!String(entry.text || '').trim()) return { ok: false, error: 'There is nothing to add' };
    if (!(await adapter.exists(path))) return { ok: false, error: 'That thought has moved to the page already' };
    const raw = String(await adapter.read(path)).replace(/\r\n/g, '\n');
    if (!raw.endsWith('\n')) return { ok: false, error: 'That thought is still arriving' };
    const record = parseCaptureRecord(raw);
    const mark = { label: record.label ?? null, isDone: record.isDone ?? null };
    await adapter.write(path, formatCaptureRecord(addCaptureSubBullet(record.text, entry), record.context, mark));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Changes ONE sub-bullet of a waiting capture in the capture's own file: `change` gets the capture text and gives the
 * new text (null = refuse). The context, label and tick stay. A capture the PC already moved, or one still
 * arriving: refused. */
async function changeCaptureText(
  adapter: PhoneAdapter,
  path: string,
  change: (text: string) => string | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    if (!(await adapter.exists(path))) return { ok: false, error: 'That thought has moved to the page already' };
    const raw = String(await adapter.read(path)).replace(/\r\n/g, '\n');
    if (!raw.endsWith('\n')) return { ok: false, error: 'That thought is still arriving' };
    const record = parseCaptureRecord(raw);
    const text = change(record.text);
    if (text === null) return { ok: false, error: 'That line is not on the thought any more' };
    const mark = { label: record.label ?? null, isDone: record.isDone ?? null };
    await adapter.write(path, formatCaptureRecord(text, record.context, mark));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** @returns whether sub-bullet number `index` of the capture text still has these words */
function hasPointWords(text: string, index: number, words: string): boolean {
  const point = splitCaptureThought(text).points[index - 1];
  return Boolean(point) && point.text === words;
}

/** Saves the new words of one sub-bullet of a waiting capture (the level and the others stay). */
function setPhoneCapturePoint(
  adapter: PhoneAdapter,
  path: string,
  change: { pointIndex: number; was: string; text: string }
) {
  return changeCaptureText(adapter, path, (text) =>
    hasPointWords(text, change.pointIndex, change.was)
      ? replaceCapturePoint(text, change.pointIndex, change.text)
      : null
  );
}

/** Saves a line after the block of one sub-bullet of a waiting capture (`was`: its words, to be sure it is
 * that one). */
async function insertPhoneCapturePoint(
  adapter: PhoneAdapter,
  path: string,
  entry: { pointIndex: number; was: string; text: string; depth: number }
): Promise<{ ok: true; pointIndex?: number; depth?: number } | { ok: false; error: string }> {
  let landed: { pointIndex: number; depth: number } | null = null;
  const done = await changeCaptureText(adapter, path, (text) => {
    if (!hasPointWords(text, entry.pointIndex, entry.was)) return null;
    const { words, points } = splitCaptureThought(text);
    const spot = getInsertPlace([{ text: words, depth: 0 }, ...points], entry.pointIndex, entry.depth);
    landed = spot && { pointIndex: spot.at, depth: spot.depth };
    return insertCapturePoint(text, entry);
  });
  return done.ok && landed ? { ok: true, ...(landed as object) } : done;
}

/** The captures still waiting in _phone-inbox\ (not yet on the PC's page), oldest first, as { name, path, text,
 * context, time }. A file with no closing newline is still arriving and is left out; so is one with no words. */
async function listPhoneCaptures(adapter: PhoneAdapter): Promise<PendingCapture[]> {
  if (!(await adapter.exists(PHONE_INBOX_DIR))) return [];
  const listing = await adapter.list(PHONE_INBOX_DIR);
  const pending: PendingCapture[] = [];
  for (const file of (listing.files as string[]).filter(isPhoneRecord).sort(compareCaptureFiles)) {
    let raw: string;
    try {
      raw = String(await adapter.read(file)).replace(/\r\n/g, '\n');
    } catch {
      continue; // (one unreadable file skips only itself)
    }
    if (!raw.endsWith('\n') || !raw.trim()) continue;
    const record = parseCaptureRecord(raw);
    const name = file.slice(file.lastIndexOf('/') + 1);
    const time = getCaptureTime(name);
    if (record.text && time) pending.push({ name, path: file, time, ...record });
  }
  return pending;
}

const CAPTURE_TIME = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/;

/** The local time a capture file name carries (YYYYMMDD-HHMMSS-...), or null. */
function getCaptureTime(name: string): Date | null {
  const baseName = String(name || '');
  const match = CAPTURE_TIME.exec(baseName.slice(baseName.lastIndexOf('/') + 1));
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  const time = new Date(year, month - 1, day, hour, minute, second);
  return Number.isNaN(time.getTime()) ? null : time;
}

/** Undo a park: the file moves to done\ (so the drain skips it); false = it was already gone. */
async function movePhoneCaptureToDone(adapter: PhoneAdapter, path: string): Promise<boolean> {
  if (!(await adapter.exists(path))) return false;
  if (!(await adapter.exists(PHONE_DONE_DIR))) await adapter.mkdir(PHONE_DONE_DIR);
  const doneName = await getFreeCopyName(path.slice(path.lastIndexOf('/') + 1), (candidate) =>
    adapter.exists(`${PHONE_DONE_DIR}/${candidate}`)
  );
  await adapter.rename(path, `${PHONE_DONE_DIR}/${doneName}`);
  return true;
}

const isPhoneRecord = (file: string): boolean => /^[^/]+\.md$/.test(file.slice(file.lastIndexOf('/') + 1));

async function movePhoneInbox(adapter: PhoneAdapter, hub: PhoneHub): Promise<{ moved: string[]; waiting: string[] }> {
  const result = { moved: [] as string[], waiting: [] as string[] };
  if (!(await adapter.exists(PHONE_INBOX_DIR))) return result;
  const listing = await adapter.list(PHONE_INBOX_DIR);
  const records = (listing.files as string[]).filter(isPhoneRecord).sort(compareCaptureFiles);
  for (const file of records) {
    const baseName = file.slice(file.lastIndexOf('/') + 1);
    try {
      const raw = String(await adapter.read(file)).replace(/\r\n/g, '\n');
      if (!raw.endsWith('\n') || !raw.trim()) {
        result.waiting.push(baseName);
        continue;
      }
      result.moved.push(await moveOneRecord({ adapter, hub }, file, raw));
    } catch {
      result.waiting.push(baseName); // (it stays where it is and does not hold up the rest)
    }
  }
  return result;
}

/** One waiting record into the hub and to done\, the same way movePhoneInbox does each. THROWS when it cannot (the
 * record stays where it is). */
async function movePhoneRecord(adapter: PhoneAdapter, hub: PhoneHub, file: string): Promise<void> {
  if (!(await adapter.exists(file))) throw new Error('That thought has moved to the page already');
  const raw = String(await adapter.read(file)).replace(/\r\n/g, '\n');
  if (!raw.endsWith('\n') || !raw.trim()) throw new Error('That thought is still arriving');
  await moveOneRecord({ adapter, hub }, file, raw);
}

/** One record into the hub, then its original to done\ (only after the write finished).
 * @returns the hub's name for it */
async function moveOneRecord(places: { adapter: PhoneAdapter; hub: PhoneHub }, file: string, raw: string) {
  const { adapter, hub } = places;
  const baseName = file.slice(file.lastIndexOf('/') + 1);
  // (a rename that failed last time left the capture here with its copy already in the hub: do not write it twice)
  const isCopied = !!hub.read && (await hub.exists(baseName)) && (await hub.read(baseName)) === raw;
  const hubName = isCopied ? baseName : await getFreeCopyName(baseName, (candidate) => hub.exists(candidate));
  if (!isCopied) await hub.write(hubName, raw);
  // (a label picked on the phone while the hub write ran: read the file again and carry the change through)
  const latest = String(await adapter.read(file)).replace(/\r\n/g, '\n');
  if (latest !== raw && latest.endsWith('\n') && latest.trim()) await hub.write(hubName, latest);
  if (!(await adapter.exists(PHONE_DONE_DIR))) await adapter.mkdir(PHONE_DONE_DIR);
  const doneName = await getFreeCopyName(baseName, (candidate) => adapter.exists(`${PHONE_DONE_DIR}/${candidate}`));
  await adapter.rename(file, `${PHONE_DONE_DIR}/${doneName}`);
  return hubName;
}

if (typeof module !== 'undefined')
  module.exports = {
    PHONE_INBOX_DIR,
    addPhoneCapture,
    movePhoneInbox,
    movePhoneRecord,
    movePhoneCaptureToDone,
    setPhoneCaptureLabel,
    setPhoneCaptureText,
    addPhoneCaptureSubBullet,
    setPhoneCapturePoint,
    insertPhoneCapturePoint,
    listPhoneCaptures,
    getCaptureTime
  };
