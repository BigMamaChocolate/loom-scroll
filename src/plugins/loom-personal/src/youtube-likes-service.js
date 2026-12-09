// caps: notes-read, notes-write, local-model, network
// The YouTube likes service (any device): the one-off import of old likes from a Takeout file (saved as it goes; a
// second run names only the likes still unnamed), the count of what waits, and the review job the batch page takes
// (youtube-review-job). Likes wait in the plugin's own saved file (youtube-plugin-files) and become notes only when
// filed from the review. Only i.ytimg.com and YouTube's oEmbed lookup are called here, through injected functions, so
// tests use fake answers. There is no sign-in: new likes come from a playlist feed
// (youtube-playlist-feed).
// makeLikesService({ files, fetchBinary, adapter, getTopics, askModel?, findNoteByVideoId? })
//   findNoteByVideoId(id) -> path | null: the note that records the id, from the metadata cache
//   fetchBinary(url) -> ArrayBuffer;  files = { readState, saveState }
//   fetchJson?(url) -> { status, json }: the oEmbed lookup that names imported likes
//   -> { importTakeout(csvText) -> { found, added, unnamed }, hasWaiting(source), countWaiting(source),
//        makeReviewJob(source) -> { title, intro, topics, loadBatch(dealt), fileRows(answers) } }
// Tested in Node (test/youtube-likes-service.test.js).
const { addPending } = require('../../../bolts/src/youtube-pending/youtube-pending.ts');
const { readKnownNotes } = require('../../../bolts/src/youtube-file-likes/youtube-file-likes.ts');
const { parseTakeoutCsv } = require('../../../bolts/src/youtube-takeout-csv/youtube-takeout-csv.ts');
const { getOembedUrl, getOembedInfo } = require('../../../bolts/src/link-oembed/link-oembed.ts');
const { makeReviewJobOf } = require('./youtube-review-job.js');

const NO_LIKES_IN_FILE = 'No liked videos in that file. Pick "Liked videos.csv" from the Takeout playlists folder.';
// A Takeout file holds only video ids; the title and channel come from YouTube's public oEmbed lookup, and a like the
// lookup cannot name keeps this title
const TAKEOUT_TITLE = 'YouTube video';
const STATUS_OK = 200;
const SAVE_NAMES_EVERY = 10; // names kept in the saved list after this many lookups
const WATCH_URL = 'https://www.youtube.com/watch?v=';

/** The title and channel of one video from the public oEmbed lookup, or null when it cannot say. */
async function lookUpVideo(deps, videoId) {
  if (!deps.fetchJson) return null;
  try {
    const reply = await deps.fetchJson(getOembedUrl(WATCH_URL + videoId, 'youtube'));
    const info = reply.status === STATUS_OK ? getOembedInfo(reply.json) : null;
    return info && info.title ? { title: info.title, channel: info.author } : null;
  } catch (error) {
    return null; // counted as unnamed by the caller, which says so
  }
}

/** Keeps the names found so far in the saved list (read again: a review may have changed it meanwhile). */
function saveNames(files, names) {
  const state = files.readState();
  files.saveState({
    ...state,
    pending: state.pending.map((like) => (names.has(like.id) ? { ...like, ...names.get(like.id) } : like))
  });
}

/**
 * Names the likes that still have the plain title, one lookup each in turn, saving every few names so closing
 * Obsidian part way loses none; returns how many stayed unnamed.
 */
async function nameLikes({ files, deps }, ids) {
  const unnamedIds = files
    .readState()
    .pending.filter((like) => ids.has(like.id) && like.title === TAKEOUT_TITLE)
    .map((like) => like.id);
  let names = new Map();
  let unnamed = 0;
  for (const videoId of unnamedIds) {
    const named = await lookUpVideo(deps, videoId);
    if (named) names.set(videoId, named);
    else unnamed++;
    if (names.size >= SAVE_NAMES_EVERY) {
      saveNames(files, names);
      names = new Map();
    }
  }
  if (names.size) saveNames(files, names);
  return unnamed;
}

function makeLikesService(deps) {
  const { files, fetchBinary, adapter, getFolders } = deps;

  /**
   * Ids that need no queueing: already waiting, let go, or already notes in the vault. The notes come from the lookup
   * when there is one (any folder; nothing is read), else from Links/YouTube only.
   */
  async function getFiledIds(items) {
    if (deps.findNoteByVideoId)
      return items.map((item) => item.id).filter((videoId) => deps.findNoteByVideoId(videoId));
    return [...(await readKnownNotes(adapter, { isWholeVault: false, folders: getFolders && getFolders() })).keys()];
  }

  /** Queues the likes a Takeout file lists as old likes, apart from ones already waiting, let go or filed. */
  async function importTakeout(csvText) {
    const found = parseTakeoutCsv(csvText);
    if (!found.length) throw new Error(NO_LIKES_IN_FILE);
    const state = files.readState();
    const likes = found.map((item) => ({
      id: item.id,
      title: TAKEOUT_TITLE,
      channel: '',
      likedAt: item.likedAt,
      kind: '',
      seconds: null
    }));
    const next = addPending(state, { likes, source: 'old', knownIds: await getFiledIds(found) });
    files.saveState(next); // waiting at once, before any name is looked up
    const unnamed = await nameLikes({ files, deps }, new Set(found.map((item) => item.id)));
    return { found: found.length, added: next.pending.length - state.pending.length, unnamed };
  }

  const makeReviewJob = makeReviewJobOf({
    files,
    adapter,
    fetchBinary,
    findNoteByVideoId: deps.findNoteByVideoId,
    getFolders,
    getTopics: deps.getTopics,
    askModel: deps.askModel
  });

  return {
    importTakeout,
    hasWaiting: (source) => files.readState().pending.some((like) => like.source === source),
    countWaiting: (source) => files.readState().pending.filter((like) => like.source === source).length,
    makeReviewJob
  };
}

if (typeof module !== 'undefined') module.exports = { makeLikesService };
