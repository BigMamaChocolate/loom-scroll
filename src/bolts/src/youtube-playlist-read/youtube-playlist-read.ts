// caps: network
// Bolts: reads one public or unlisted YouTube playlist through an injected requestUrl (Obsidian's; this file has no
// network of its own, so tests pass fake answers). The feed gives the first 15 videos, in the playlist's own order.
// readPlaylist({ requestUrl, playlistId }) -> records (the shape of a like); throws Error(PLAYLIST_ERROR) when the feed
//   answers anything but a feed (a wrong, private or Liked list is a 404 page); throws Error(OFFLINE_ERROR) with
//   isOffline = true when the request cannot go out at all, so a caller can tell no network from a bad playlist
// Tested in Node (test/youtube-playlist-read/youtube-playlist-read.test.js).
const { getFeedUrl } = require('../youtube-playlist-id/youtube-playlist-id.ts');
const { parsePlaylistFeed } = require('../youtube-playlist-parse/youtube-playlist-parse.ts');

const OK_STATUS = 200;
const PLAYLIST_ERROR = 'This playlist could not be read. Check it is public or unlisted.';
const OFFLINE_ERROR = 'Could not reach YouTube. Check the connection.';

type RequestUrl = (request: Record<string, unknown>) => Promise<{ status: number; text?: string }>;

async function readPlaylist(setup: { requestUrl: RequestUrl; playlistId: string }): Promise<any[]> {
  let reply;
  try {
    reply = await setup.requestUrl({ url: getFeedUrl(setup.playlistId), throw: false });
  } catch (error) {
    throw Object.assign(new Error(OFFLINE_ERROR, { cause: error }), { isOffline: true });
  }
  const records = reply.status === OK_STATUS ? parsePlaylistFeed(reply.text) : null;
  if (!records) throw new Error(PLAYLIST_ERROR);
  return records;
}

if (typeof module !== 'undefined') module.exports = { readPlaylist, PLAYLIST_ERROR, OFFLINE_ERROR };
