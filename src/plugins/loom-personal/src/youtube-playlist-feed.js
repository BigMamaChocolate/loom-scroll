// caps: network
// A YouTube playlist as a source, with no sign-in: when settings hold a playlist (a link or its id), its feed's videos
// (the first 15, in the playlist's own order) are queued in the same waiting list the likes use, as new likes, so the
// same review files them as notes with their pictures. Videos already waiting, let go or already notes are skipped.
// makePlaylistFeed({ files, requestUrl, getPlaylist, findNoteByVideoId })
//   files = { readState, saveState } (the likes' files); getPlaylist() -> the saved link or id; requestUrl: Obsidian's
//   -> { poll() -> { added } }; poll throws the plain line when the feed cannot be read, and changes nothing then
// makePlaylistRunner({ feed, Notice }) -> { bringIn(), poll() } that tell a failure in a notice: bringIn (a command)
//   every time, poll (the timer) once until it works again and never while offline (no network is not news every
//   10 minutes; the command still says it)
// Tested in Node (test/youtube-playlist-feed.test.js and youtube-likes-commands.test.js).
const { addPending } = require('../../../bolts/src/youtube-pending/youtube-pending.ts');
const { readPlaylist } = require('../../../bolts/src/youtube-playlist-read/youtube-playlist-read.ts');
const { getPlaylistId } = require('../../../bolts/src/youtube-playlist-id/youtube-playlist-id.ts');

function makePlaylistFeed(setup) {
  const { files, requestUrl, getPlaylist, findNoteByVideoId } = setup;
  return {
    poll: async () => {
      const playlistId = getPlaylistId(getPlaylist());
      if (!playlistId) return { added: 0 };
      const records = await readPlaylist({ requestUrl, playlistId });
      const state = files.readState();
      const knownIds = records.map((record) => record.id).filter((videoId) => findNoteByVideoId(videoId));
      const next = addPending(state, { likes: records, source: 'new', knownIds });
      const added = next.pending.length - state.pending.length;
      if (added) files.saveState(next);
      return { added };
    }
  };
}

function makePlaylistRunner({ feed, Notice }) {
  let isFailing = false;
  const attempt = async (tellFailure) => {
    try {
      const result = await feed.poll();
      isFailing = false;
      return result;
    } catch (error) {
      const isOffline = error.isOffline === true;
      if (tellFailure(isFailing, isOffline)) new Notice(error.message);
      isFailing = isFailing || !isOffline; // (being offline is not the playlist failing)
      return { added: 0 };
    }
  };
  return {
    bringIn: () => attempt(() => true),
    poll: () => attempt((wasFailing, isOffline) => !wasFailing && !isOffline)
  };
}

if (typeof module !== 'undefined') module.exports = { makePlaylistFeed, makePlaylistRunner };
