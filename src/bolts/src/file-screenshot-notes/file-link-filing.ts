// caps: notes-write, network
// Files one shared link as an undo step (see file-screenshot-notes): the network first (a throw there leaves the intake
// where it is), then the note, the fingerprint and the intake's move into done\shots\. No picture or video moves: the
// thumbnail is saved by file-link-note.
// makeLinkFiling(adapter, shot, { inbox, fetchers, folders? }) -> the filing record (linkMade lists what to take back)
//   shot = the intake (path, taken, url, body, hash); inbox = { adapter, doneDir, isOutside }
// Tested in Node (test/file-screenshot-notes/file-link-filing.test.js).
const { addFiledFingerprint } = require('../keep-filed-fingerprints/keep-filed-fingerprints.ts');
const { makeLinkNote } = require('./file-link-note.ts');
const { makeFolder, getDonePath, getFolderOf } = require('./adapter-files.ts');

async function makeLinkFiling(adapter: any, shot: any, job: { inbox: any; fetchers: any; folders?: unknown }) {
  const { inbox, fetchers, folders } = job;
  const made = await makeLinkNote(adapter, { ...shot, folders }, fetchers);
  const intakeDone = getDonePath(shot.path, shot.taken, inbox.doneDir);
  const filing: any = {
    notePath: made.notePath,
    intake: { from: shot.path, to: intakeDone },
    fingerprint: shot.hash,
    linkMade: { madePaths: made.madePaths, ...(made.edited ? { edited: made.edited } : {}) }
  };
  if (inbox.isOutside) filing.isOutside = true;
  await addFiledFingerprint(inbox.adapter, inbox.doneDir, shot.hash);
  await makeFolder(inbox.adapter, getFolderOf(intakeDone));
  await inbox.adapter.rename(shot.path, intakeDone);
  return filing;
}

if (typeof module !== 'undefined') module.exports = { makeLinkFiling };
