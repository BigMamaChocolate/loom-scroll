// caps: notes-write
// Sets intakes aside once dealt with (never deleted), through the vault adapter only: a repeat or a blank leaves the
// inbox for done\shots\YYYYMM\, a trashed one for done\shots\trash\YYYYMM\.
// setAsideSeen(inbox, names, filedHashes) -> repeats (and the files that came with them) move to done\
// setAsideBlank(inbox, names) -> how many blank intakes moved to done\ (never remembered as filed)
// setAsideTrashed(inbox, shot) -> the trashed intake, its picture and its video move to done\shots\trash\YYYYMM\; its
//   fingerprint is kept so a later copy is set aside like a repeat
// getPassedOver(answer, { inbox, found, filedBefore }) -> null when the shot is to be filed, else how many it trashed
//   (skip: 0, it stays waiting; trash: 1)
// inbox = { adapter, shotsDir, doneDir } (the file-screenshot-notes inbox)
// Tested in Node (test/file-screenshot-notes/set-aside-intakes.test.js, and through bringInShots).
const { parseInboxRecord: parseShotIntake, getParsedHash } = require('../inbox-record/inbox-record.ts');
const { addFiledFingerprint } = require('../keep-filed-fingerprints/keep-filed-fingerprints.ts');
const { makeFolder, getFolderOf, getDonePath } = require('./adapter-files.ts');
const { INTAKE_BY_KIND } = require('../intake-types/intake-types.ts');

const TRASH_DIR = 'trash';
interface AsideInbox {
  adapter: any;
  shotsDir: string;
  doneDir: string;
}

/** Repeats leave shots\ for done\ without a note (the intake and, if one came with it, its picture). */
async function setAsideSeen(inbox: AsideInbox, names: string[], filedHashes: Set<string>): Promise<void> {
  const { adapter, shotsDir, doneDir } = inbox;
  for (const name of names) {
    const path = `${shotsDir}/${name}`;
    const parsed = parseShotIntake(String(await adapter.read(path)));
    if (parsed.status !== 'ready') continue;
    // a repeat of a screenshot still waiting (skipped for now) stays: the original must not look filed
    if (!filedHashes.has(getParsedHash(parsed))) continue;
    await makeFolder(adapter, getFolderOf(getDonePath(path, parsed.taken, doneDir)));
    await adapter.rename(path, getDonePath(path, parsed.taken, doneDir));
    const row = INTAKE_BY_KIND[parsed.type] || INTAKE_BY_KIND.shot;
    for (const extra of row.extraFiles ? row.extraFiles(parsed.taken) : [`${parsed.taken}-shot.jpg`]) {
      const file = `${shotsDir}/${extra}`;
      if (await adapter.exists(file)) await adapter.rename(file, getDonePath(file, parsed.taken, doneDir));
    }
  }
}
/** Blank intakes leave shots\ for done\ like a repeat, but are never remembered as filed (and never deleted). */
async function setAsideBlank(inbox: AsideInbox, names: string[]): Promise<number> {
  const { adapter, shotsDir, doneDir } = inbox;
  let moved = 0;
  for (const name of names) {
    const path = `${shotsDir}/${name}`;
    const parsed = parseShotIntake(String(await adapter.read(path)));
    if (parsed.status !== 'ready') continue;
    const donePath = getDonePath(path, parsed.taken, doneDir);
    await makeFolder(adapter, getFolderOf(donePath));
    await adapter.rename(path, donePath);
    moved++;
  }
  return moved;
}

/** Trash from the review window: the intake and its picture move to done\shots\trash\YYYYMM\ (never deleted), no note
 * is made, and its fingerprint is kept so a later copy of it is set aside like a repeat. */
async function setAsideTrashed(inbox: AsideInbox, shot: any): Promise<void> {
  const { adapter, doneDir } = inbox;
  const trashDir = `${doneDir}/${TRASH_DIR}`;
  await addFiledFingerprint(adapter, doneDir, shot.hash);
  for (const path of [shot.path, shot.picture, shot.video].filter(Boolean)) {
    if (!(await adapter.exists(path))) continue;
    const trashPath = getDonePath(path, shot.taken, trashDir);
    await makeFolder(adapter, getFolderOf(trashPath));
    await adapter.rename(path, trashPath);
  }
}

/** No note for this shot: null when it is to be filed; else how many it trashed (skip: 0, it stays waiting;
 * trash: 1, set aside and marked dealt with). */
async function getPassedOver(
  answer: { action: string } | undefined,
  job: { inbox: AsideInbox; found: any; filedBefore: Set<string> }
): Promise<number | null> {
  if (!answer || (answer.action !== 'skip' && answer.action !== 'trash')) return null;
  if (answer.action === 'skip') return 0;
  await setAsideTrashed(job.inbox, job.found);
  job.filedBefore.add(job.found.hash);
  return 1;
}

if (typeof module !== 'undefined') module.exports = { setAsideSeen, setAsideBlank, setAsideTrashed, getPassedOver };
