// caps: notes-write
// One small list per done folder (filed-fingerprints.json, beside the month folders) of what has already been filed,
// so a pass reads that one list and never opens the filed screenshots again (which also keeps iCloud from fetching
// old files). A fingerprint is added the moment its note is written, before the intake moves, so a failed move can
// never lead to a second note. Through the given adapter only; nothing is ever deleted.
// getFiledFingerprints(adapter, doneDir) -> every fingerprint in the list; a missing list is built once from the
//   intakes in the done folder's month folders, then saved
// addFiledFingerprint(adapter, doneDir, fingerprint) / removeFiledFingerprint(adapter, doneDir, fingerprint)
const { parseShotIntake, getParsedHash, isBlankShot } = require('../read-phone-screenshots/read-phone-screenshots.ts');
const { INBOX_KINDS, LINK_KINDS, LATER_KINDS } = require('../intake-types/intake-types.ts');

// any intake kept in a done folder, of every kind in the intake table: ...-shot.md, -photo.txt, -link-<N>.md, ...
const INTAKE_ENDING = new RegExp(`-(?:${INBOX_KINDS.join('|')})(?:-\\d+)?\\.(?:md|txt)$`);

// a link or a later kind (like) can be words-free; only a shot or a voice note with nothing in it is blank
const NEVER_BLANK = [...LINK_KINDS, ...LATER_KINDS];

const FINGERPRINTS_FILE = 'filed-fingerprints.json';

type FingerprintAdapter = any;

const getListPath = (doneDir: string): string => `${doneDir}/${FINGERPRINTS_FILE}`;

async function makeFolder(adapter: FingerprintAdapter, folder: string): Promise<void> {
  let built = '';
  for (const part of folder.split('/')) {
    built = built ? `${built}/${part}` : part;
    if (!(await adapter.exists(built))) await adapter.mkdir(built);
  }
}

/** The saved list, or null when there is none (or it cannot be understood, so it is built again). */
async function readList(adapter: FingerprintAdapter, doneDir: string): Promise<string[] | null> {
  const path = getListPath(doneDir);
  if (!(await adapter.exists(path))) return null;
  try {
    const saved = JSON.parse(String(await adapter.read(path)));
    return Array.isArray(saved) ? saved.filter((entry) => typeof entry === 'string') : null;
  } catch (error) {
    return null;
  }
}

async function writeList(adapter: FingerprintAdapter, doneDir: string, fingerprints: string[]): Promise<void> {
  await makeFolder(adapter, doneDir);
  await adapter.write(getListPath(doneDir), JSON.stringify([...new Set(fingerprints)]));
}

/** The one slow read: every intake in the done folder's month folders. Only runs when there is no list yet. */
async function buildList(adapter: FingerprintAdapter, doneDir: string): Promise<string[]> {
  if (!(await adapter.exists(doneDir))) return [];
  const fingerprints: string[] = [];
  const monthFolders = (await adapter.list(doneDir)).folders as string[];
  for (const folder of monthFolders) {
    const intakeFiles = ((await adapter.list(folder)).files as string[]).filter((file) => INTAKE_ENDING.test(file));
    for (const file of intakeFiles) {
      const parsed = parseShotIntake(String(await adapter.read(file)));
      if (parsed.status !== 'ready') continue;
      if (NEVER_BLANK.includes(parsed.type) || !isBlankShot(parsed)) fingerprints.push(getParsedHash(parsed));
    }
  }
  const unique = [...new Set(fingerprints)];
  if (unique.length) await writeList(adapter, doneDir, unique);
  return unique;
}

async function getFiledFingerprints(adapter: FingerprintAdapter, doneDir: string): Promise<string[]> {
  return (await readList(adapter, doneDir)) || (await buildList(adapter, doneDir));
}

async function addFiledFingerprint(adapter: FingerprintAdapter, doneDir: string, fingerprint: string): Promise<void> {
  const saved = await getFiledFingerprints(adapter, doneDir);
  if (saved.includes(fingerprint)) return;
  await writeList(adapter, doneDir, [...saved, fingerprint]);
}

async function removeFiledFingerprint(
  adapter: FingerprintAdapter,
  doneDir: string,
  fingerprint: string
): Promise<void> {
  const saved = await getFiledFingerprints(adapter, doneDir);
  if (!saved.includes(fingerprint)) return;
  await writeList(
    adapter,
    doneDir,
    saved.filter((entry) => entry !== fingerprint)
  );
}

if (typeof module !== 'undefined')
  module.exports = { FINGERPRINTS_FILE, getFiledFingerprints, addFiledFingerprint, removeFiledFingerprint };
