// caps: notes-write, outside-vault
// Bolts: files reviewed likes into the vault. One note per video, at Links/YouTube/<title>.md as before D6: the name
// comes from the title, so two devices that bring in the same like before they sync write the same path. When that
// path is taken by a note of a DIFFERENT video (or one with no recorded id) the name is "<title> <id>.md"; a note is
// never named by the id alone. Before a note is made the vault is checked for the id: the `youtube: <id>` line any
// note records, in any folder, whatever it is called or wherever the user moved it. The host hands in
// findNoteByVideoId(id) -> path | null (the plugin builds it from Obsidian's metadata cache: nothing is listed or
// read here). Without one (tests, a host without a cache) Links/YouTube and below is read once per batch and nothing
// else; no likes, nothing read. A note that already has the id (a share, an earlier
// like, one the user renamed or moved) is only given the lines it lacks, never copied, renamed or moved. The
// thumbnail is saved once to Attachments/Links/YouTube/<id>.jpg through an
// injected fetchBinary(url) (the only network call here is i.ytimg.com); a picture that fails does not stop the note.
// saveLikes(adapter, likes, { fetchBinary, findNoteByVideoId?, folders? }) ->
//   { filed: ids, failed: ids, pictureFailed: ids }
//   like = { id, title, channel, likedAt, kind, tags }; folders = the folder-names table's names (the YouTube notes
//   and pictures folders; a missing one is today's name)
// Tested in Node (test/youtube-file-likes/youtube-file-likes.test.js).
const note = require('../youtube-link-note/youtube-link-note.ts');
const { makeFolder, getFreePath: getFirstFreePath } = require('../vault-files/vault-files.ts');

type Adapter = any;

/** Makes the folders on the way to a file. */
async function makeFolders(adapter: Adapter, path: string): Promise<void> {
  await makeFolder(adapter, path.split('/').slice(0, -1).join('/'));
}

/** Adds the notes of one folder and all below it to `known` (by video id); dot-folders (.obsidian) are skipped. */
async function readFolder(adapter: Adapter, folder: string, scan: { known: Map<string, string>; seen: Set<string> }) {
  const { known, seen } = scan;
  if (folder && !(await adapter.exists(folder))) return;
  const listed = await adapter.list(folder || '/');
  for (const path of listed.files.filter((file: string) => file.endsWith('.md') && !seen.has(file))) {
    seen.add(path);
    const videoId = note.getYoutubeId(await adapter.read(path));
    if (videoId) known.set(videoId, path);
  }
  for (const sub of (listed.folders || []).filter((name: string) => !name.split('/').pop()?.startsWith('.')))
    await readFolder(adapter, sub, scan);
}

/**
 * The notes that record a `youtube:` id, by video id. Links/YouTube (and below) is read first; the rest of the vault
 * only when isWholeVault is true (the default).
 */
async function readKnownNotes(
  adapter: Adapter,
  options: { isWholeVault?: boolean; folders?: unknown } = {}
): Promise<Map<string, string>> {
  const scan = { known: new Map<string, string>(), seen: new Set<string>() };
  await readFolder(adapter, note.getNoteFolder(options.folders), scan);
  if (options.isWholeVault !== false) await readFolder(adapter, '', scan);
  return scan.known;
}

/** Saves the picture once; false when it could not be saved (logged, and the caller reports it). */
async function saveThumbnail(
  adapter: Adapter,
  videoId: string,
  setup: { fetchBinary: (url: string) => Promise<ArrayBuffer>; folders?: unknown }
): Promise<boolean> {
  const { fetchBinary, folders } = setup;
  const path = note.getPicturePath(videoId, folders);
  if (await adapter.exists(path)) return true;
  try {
    const picture = await fetchBinary(note.getThumbnailUrl(videoId));
    await makeFolders(adapter, path);
    await adapter.writeBinary(path, picture);
    return true;
  } catch (error) {
    console.warn('Loom Personal: could not save a thumbnail', error);
    return false;
  }
}

/**
 * Gives an existing note the lines it lacks. A look first so an unchanged note is never written; the change itself runs
 * under adapter.process, which hands it the text as it is at write time, so an edit made in between survives.
 */
async function mergeIntoNote(adapter: Adapter, path: string, like: any): Promise<void> {
  const text = await adapter.read(path);
  if (note.getMergedText(text, like) === text) return;
  await adapter.process(path, (current: string) => note.getMergedText(current, like));
}

/**
 * The path of a new note: its title, or "<title> <id>" when a note already sits there (it is another video's), or
 * "<title> <id> 2", "<title> <id> 3" and so on when that is taken too. It never gives up.
 */
async function getFreePath(adapter: Adapter, like: any, folders?: unknown): Promise<string> {
  const path = note.getNotePath(like.title, folders);
  if (!(await adapter.exists(path))) return path;
  const withId = path.replace(/.md$/, ` ${like.id}.md`);
  if (!(await adapter.exists(withId))) return withId;
  return getFirstFreePath(adapter, withId, (count: number) => withId.replace(/.md$/, ` ${count}.md`));
}

async function saveLikes(
  adapter: Adapter,
  likes: any[],
  setup: {
    fetchBinary: (url: string) => Promise<ArrayBuffer>;
    findNoteByVideoId?: (videoId: string) => string | null;
    folders?: unknown;
  }
) {
  if (!likes.length) return { filed: [], failed: [], pictureFailed: [] }; // (nothing to file: nothing is read)
  const { findNoteByVideoId, folders } = setup;
  // (with a lookup nothing is read for the check; the notes made in this batch are remembered in `known`)
  const known = findNoteByVideoId
    ? new Map<string, string>()
    : await readKnownNotes(adapter, { isWholeVault: false, folders });
  const filed: string[] = [];
  const failed: string[] = [];
  const pictureFailed: string[] = []; // filed, but the picture could not be saved
  for (const like of likes) {
    try {
      const existing = known.get(like.id) || (findNoteByVideoId ? findNoteByVideoId(like.id) : null);
      if (existing) {
        await mergeIntoNote(adapter, existing, like);
      } else {
        const path = await getFreePath(adapter, like, folders);
        await makeFolders(adapter, path);
        await adapter.write(path, note.getNoteText(like, like.tags || [], folders));
        known.set(like.id, path);
      }
      if (!(await saveThumbnail(adapter, like.id, setup))) pictureFailed.push(like.id);
      filed.push(like.id);
    } catch (error) {
      console.warn('Loom Personal: could not file a like', error);
      failed.push(like.id);
    }
  }
  return { filed, failed, pictureFailed };
}

if (typeof module !== 'undefined') module.exports = { saveLikes, readKnownNotes };
