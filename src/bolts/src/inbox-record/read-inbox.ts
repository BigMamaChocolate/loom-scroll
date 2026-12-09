// caps: none
// The one reader for every door. Reads the intake records of one inbox folder (the vault's _phone-inbox/shots, or the
// Shortcuts folder outside the vault) through the vault adapter (works on phone and PC); it never writes, renames or
// removes anything. Filing the notes is file-screenshot-notes' job. One unreadable file waits and the rest go on.
// readInbox(adapter, knownHashes, dir = INBOX_DIR) ->
//   { ready: records, waiting: names, reasons: [{ name, reason }], seen: names, blank: names, later: names }
//   a record = { name, path, type, kept, taken, body, hash, url?, note?, from?, picture?, video? }
//   waiting names each have one entry in reasons (a REASONS value); seen = same as one already filed or earlier in this
//   pass; later = park, Tucker drop and like records: the record is known but nothing files it yet.
// Tested in Node (test/inbox-record/, test/read-phone-screenshots/).
const { INBOX_DIR, INBOX_FILE, UNSTAMPED_FILE, MEDIA_KINDS } = require('./inbox-record.ts');
const { parseInboxRecord, isBlankShot, getShotHash, getMediaHash, getParsedHash } = require('./inbox-record.ts');
const { REASONS, makeWaiting } = require('./waiting-reasons.ts');
const { LATER_KINDS } = require('../intake-types/intake-types.ts');

type Reason = { name: string; reason: string };
interface InboxRead {
  ready: any[];
  waiting: string[];
  reasons: Reason[];
  seen: string[];
  blank: string[];
  later: string[];
}
interface Job {
  parsed: any;
  name: string;
  path: string;
  allFiles: string[];
  dir: string;
}

const getNameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

/** The name goes to waiting, with its one reason. */
function setWaiting(result: InboxRead, name: string, reason: string): void {
  result.waiting.push(name);
  result.reasons.push(makeWaiting(name, reason));
}

/** The jpg of a photo, or the poster and mp4 of a clip, beside the record; undefined while one is still arriving. */
function getMediaPaths(allFiles: string[], dir: string, parsed: any): { picture: string; video?: string } | undefined {
  const picture = `${dir}/${parsed.taken}-${parsed.type}.jpg`;
  const video = `${dir}/${parsed.taken}-clip.mp4`;
  if (!allFiles.includes(picture)) return undefined;
  if (parsed.type === 'photo') return { picture };
  return allFiles.includes(video) ? { picture, video } : undefined;
}

/** Ready, or a repeat of one already seen: the first of a hash is ready, any later one is seen. */
function setReadyOrSeen(result: InboxRead, seenHashes: Set<string>, job: Job & { hash: string; extra?: object }): void {
  const { parsed, name, path, hash } = job;
  if (seenHashes.has(hash)) {
    result.seen.push(name);
    return;
  }
  seenHashes.add(hash);
  result.ready.push({ ...parsed, name, path, hash, ...job.extra });
}

/** A photo or clip: waiting while its media is still arriving, else ready or a repeat. */
function sortMedia(result: InboxRead, seenHashes: Set<string>, job: Job): void {
  const media = getMediaPaths(job.allFiles, job.dir, job.parsed);
  if (!media) setWaiting(result, job.name, REASONS.noPicture);
  else {
    const hash = getMediaHash(job.parsed.type, job.parsed.taken, job.parsed.body);
    setReadyOrSeen(result, seenHashes, { ...job, hash, extra: media });
  }
}

/** A screenshot or voice note: waiting (its picture is not here yet), blank, a repeat, or ready. */
function sortPlain(result: InboxRead, seenHashes: Set<string>, job: Job): void {
  const { parsed, name, dir } = job;
  const picturePath = `${dir}/${parsed.taken}-shot.jpg`;
  if (isBlankShot(parsed)) result.blank.push(name);
  else if (parsed.kept === 'picture' && !job.allFiles.includes(picturePath))
    setWaiting(result, name, REASONS.noPicture);
  else {
    const extra = parsed.kept === 'picture' ? { picture: picturePath } : undefined;
    setReadyOrSeen(result, seenHashes, { ...job, hash: getShotHash(parsed.kept, parsed.body), extra });
  }
}

/** One parsed record to the list it belongs in. */
function sortRecord(result: InboxRead, seenHashes: Set<string>, job: Job): void {
  const { parsed, name } = job;
  if (LATER_KINDS.includes(parsed.type)) result.later.push(name);
  else if (MEDIA_KINDS.includes(parsed.type)) sortMedia(result, seenHashes, job);
  else if (parsed.type === 'link') setReadyOrSeen(result, seenHashes, { ...job, hash: getParsedHash(parsed) });
  else sortPlain(result, seenHashes, job);
}

/** A record's text, or null when it cannot be read (an iCloud placeholder not downloaded yet). */
async function getRecordText(adapter: any, path: string): Promise<string | null> {
  try {
    return await adapter.read(path);
  } catch (error) {
    return null;
  }
}

/** Every record name one read saw (ready, waiting, repeats, blank, later); the sign-of-life line reads its time. */
const getReadNames = (read: InboxRead): string[] => [
  ...read.ready.map((record: any) => record.name),
  ...read.waiting,
  ...read.seen,
  ...read.blank,
  ...read.later
];

/** dir is the vault's _phone-inbox/shots unless the inbox sits in a folder outside the vault (then a full path). */
async function readInbox(adapter: any, knownHashes: Iterable<string>, dir: string = INBOX_DIR): Promise<InboxRead> {
  const result: InboxRead = { ready: [], waiting: [], reasons: [], seen: [], blank: [], later: [] };
  if (!(await adapter.exists(dir))) return result;
  const allFiles = (await adapter.list(dir)).files as string[];
  const seenHashes = new Set(knownHashes);
  for (const path of [...allFiles].sort()) {
    const name = getNameOf(path);
    if (!INBOX_FILE.test(name)) {
      if (UNSTAMPED_FILE.test(name)) setWaiting(result, name, REASONS.noStamp);
      continue;
    }
    const text = await getRecordText(adapter, path);
    const parsed = text === null ? { status: 'wait', reason: REASONS.unreadable } : parseInboxRecord(text);
    if (parsed.status === 'wait') setWaiting(result, name, parsed.reason);
    else if (parsed.status === 'ready') sortRecord(result, seenHashes, { parsed, name, path, allFiles, dir });
  }
  return result;
}

if (typeof module !== 'undefined') module.exports = { readInbox, getReadNames, LATER_KINDS };
