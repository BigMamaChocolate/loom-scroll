// caps: notes-read, notes-write, local-model, network
// YouTube in the plugin, on the PC and on the phone alike: the two palette commands, the 10-minute poll while Obsidian
// is open, and the controller the settings section uses. There is no sign-in: new videos come from the playlist set in
// settings. Everything that touches the world (files, http, the file chooser, the clock) comes in through deps.
// registerYouTubeLikes(plugin, deps) -> the controller, or null without Platform
//   deps = { Notice, Modal, Platform, requestUrl, files, filesReady?, pickFile, askModel? }
//   filesReady = a promise that the saved waiting list has been read; nothing reads or saves the list before it
//   controller = { hasOldWaiting, countWaiting(source), chooseTakeoutFile(doc?), bringInPlaylist }
//   doc = the window that was clicked (Settings is its own window); the file chooser opens there
// The playlist set in settings (youtube-playlist-feed) is read on the poll and by "Review new likes".
// Commands: "Review new likes", "Import old likes (Takeout)". The review is the Sort old screenshots window with the
// rows (shuttle youtube-review-rows, tapestry draw-like-row).
// Tested in Node (test/youtube-likes-commands.test.js).
const { makeLikesService } = require('./youtube-likes-service.js');
const { makeLinkFetchers } = require('./link-fetchers.js');
const { makeNoteLookup } = require('./youtube-note-lookup.js');
const { makePlaylistFeed, makePlaylistRunner } = require('./youtube-playlist-feed.js');
const {
  makeSortWaitingScreenshotsModalOf
} = require('../../../tapestry/src/windows/show-sort-waiting-screenshots-window.ts');
const { drawLikeRow } = require('../../../tapestry/src/windows/draw-like-row.ts');
const likeRows = require('../../../shuttle/src/home/youtube-review-rows.ts');
const { getCleanTopics } = require('../../../shuttle/src/home/topic-tags.ts');
const { getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');

const POLL_MS = 600000; // every 10 minutes while Obsidian is open

/** The picture call, through Obsidian's requestUrl (it works without CORS). */
const makeFetchBinary = (requestUrl) => async (url) => (await requestUrl({ url })).arrayBuffer;

function makeService(plugin, deps) {
  return makeLikesService({
    files: deps.files,
    fetchBinary: makeFetchBinary(deps.requestUrl),
    fetchJson: makeLinkFetchers(deps.requestUrl).fetchJson,
    adapter: plugin.app.vault.adapter,
    findNoteByVideoId: makeNoteLookup(plugin.app),
    getFolders: () => getFoldersOf(plugin.settings),
    getTopics: () => getCleanTopics(plugin.settings.topics),
    askModel: deps.askModel
  });
}

/** The playlist set in settings, read through the same files and note lookup the likes use. */
function makePlaylist(plugin, deps) {
  const waitForFiles = (run) => async () => {
    await deps.filesReady;
    return run();
  };
  const feed = makePlaylistFeed({
    files: deps.files,
    requestUrl: deps.requestUrl,
    getPlaylist: () => plugin.settings.youtubePlaylist,
    findNoteByVideoId: makeNoteLookup(plugin.app)
  });
  const runner = makePlaylistRunner({ feed, Notice: deps.Notice });
  return { bringIn: waitForFiles(runner.bringIn), poll: waitForFiles(runner.poll) };
}

function openReview(setup, source) {
  const { plugin, deps, service } = setup;
  const ReviewModal = deps.ReviewModal || makeSortWaitingScreenshotsModalOf(deps.Modal);
  const job = {
    ...service.makeReviewJob(source),
    rowModel: likeRows,
    drawRow: drawLikeRow,
    modalClass: 'lp-yt-review'
  };
  new ReviewModal(plugin.app, job).open();
}

/** "Added old likes." (no number) or, when every like was filed or waiting already, says that. */
function getImportLine(result) {
  if (!result.added) return 'Those old likes are already filed or waiting for review.';
  const unnamed = result.unnamed ? ' Some could not be named and show as "YouTube video".' : '';
  return 'Added old likes. They wait in the Old likes review.' + unnamed;
}

/** Reads the chosen Takeout file, queues its likes, and says what it added (errors go to the caller's notice). */
async function importChosenFile(service, deps, doc) {
  const text = await deps.pickFile(doc);
  if (text === null || text === undefined) return false;
  new deps.Notice('Reading the Takeout file. A long list can take a minute.');
  new deps.Notice(getImportLine(await service.importTakeout(text)));
  return true;
}

/** The palette commands; the Takeout import runs only when no old likes wait, then their review opens. */
function addLikeCommands(setup, chooseTakeoutFile) {
  const { plugin, service, playlist } = setup;
  plugin.addCommand({
    id: 'review-new-likes',
    name: 'Review new likes',
    callback: async () => {
      await playlist.bringIn(); // (waits for the saved list first)
      openReview(setup, 'new');
    }
  });
  plugin.addCommand({
    id: 'import-old-likes',
    name: 'Import old likes (Takeout)',
    callback: async () => {
      await setup.deps.filesReady;
      if (!service.hasWaiting('old')) await chooseTakeoutFile();
      if (service.hasWaiting('old')) openReview(setup, 'old');
    }
  });
}

function registerYouTubeLikes(plugin, deps) {
  const { Notice, Platform } = deps;
  if (!Platform) return null;
  const service = makeService(plugin, deps);
  // (the poll looks and queues; it pops nothing up, Home speaks when it is opened; an unreadable playlist says so)
  const playlist = makePlaylist(plugin, deps);
  const chooseTakeoutFile = async (doc) => {
    try {
      await importChosenFile(service, deps, doc);
    } catch (error) {
      new Notice('Could not read the Takeout file: ' + error.message);
    }
  };
  addLikeCommands({ plugin, deps, service, playlist }, chooseTakeoutFile);
  plugin.app.workspace.onLayoutReady(() => playlist.poll());
  plugin.registerInterval(globalThis.setInterval(() => playlist.poll(), POLL_MS));
  return {
    hasOldWaiting: () => service.hasWaiting('old'),
    countWaiting: service.countWaiting,
    chooseTakeoutFile,
    bringInPlaylist: playlist.bringIn
  };
}

if (typeof module !== 'undefined') module.exports = { registerYouTubeLikes };
