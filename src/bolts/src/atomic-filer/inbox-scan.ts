// caps: none
// Bolts (thin wrapper over the vault adapter): which inbox files are ready to file. Ports inbox_files, too_fresh and
// the empty-file part of is_ready of dev/engine/zk.py, for typed notes only (.md and .txt, never audio or
// subtitles). Not read: names starting with "." or "~", sub folders (so `_failed` is left alone), empty files, a .md
// edited less than `settleMs` ago (it may still be typed in Obsidian), a file another device has claimed. The Park
// folder (options.parkFolder) gives only its parked thoughts (`<stamp>-park.md`), never its other notes.
// scanInbox(adapter, folders, { now, settleMs, deviceId, parkFolder? }) -> [{ path, original, name, mtime, claim }],
//   oldest first
//   path: where the file is now (a claim name when claimed); original: its path before any claim; name: its file name
// Tested in Node (test/atomic-filer/inbox-scan.test.js).
const { parseClaim, getClaimState } = require('./inbox-claim.ts');
const { isParkName } = require('./park-note-tags.ts');

const TYPED_NOTE = /\.(md|txt)$/i;
const SKIPPED_START = /^[.~]/;

type ScanOptions = { now: number; settleMs: number; deviceId: string; parkFolder?: string };
type InboxFile = { path: string; original: string; name: string; mtime: number; claim: any };

const getLastPart = (path: string): string => path.split('/').pop() || path;

/** @returns {Promise<InboxFile|null>} the file when it is ready to file, else null */
async function readCandidate(adapter: any, path: string, options: ScanOptions): Promise<InboxFile | null> {
  const claim = parseClaim(path);
  const original = claim ? claim.original : path;
  const name = getLastPart(original);
  if (!TYPED_NOTE.test(name) || SKIPPED_START.test(name)) return null;
  const state = getClaimState(claim, options.deviceId, options.now);
  if (state === 'theirs') return null;
  const stat = await adapter.stat(path);
  if (!stat || !stat.size) return null;
  const isTyping = !claim && /\.md$/i.test(name) && options.now - stat.mtime < options.settleMs;
  if (isTyping) return null;
  return { path, original, name, mtime: stat.mtime, claim };
}

async function listFolder(adapter: any, folder: string): Promise<string[]> {
  try {
    return (await adapter.list(folder)).files;
  } catch (error) {
    return []; // a folder that is not there (yet) has nothing waiting
  }
}

async function scanInbox(adapter: any, folders: string[], options: ScanOptions): Promise<InboxFile[]> {
  const found: InboxFile[] = [];
  const { parkFolder } = options;
  const places = parkFolder && !folders.includes(parkFolder) ? [...folders, parkFolder] : folders;
  for (const folder of places) {
    const isParkOnly = folder === parkFolder && !folders.includes(folder);
    for (const path of await listFolder(adapter, folder)) {
      if (isParkOnly && !isParkName(getLastPart(path))) continue;
      try {
        const file = await readCandidate(adapter, path, options);
        if (file) found.push(file);
      } catch (error) {
        // a file that cannot be read right now (still being copied) is looked at again next time
      }
    }
  }
  return found.sort((left, right) => left.mtime - right.mtime);
}

if (typeof module !== 'undefined') module.exports = { scanInbox };
