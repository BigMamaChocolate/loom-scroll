// caps: none
// Shuttle: the saved YouTube playlist (setting youtubePlaylist, synced): the bare id of a public or unlisted playlist,
// or '' for none.
// getCleanYoutubePlaylist(raw) -> the bare id, or '' when the value is not a playlist link or id
// getPlaylistId is passed on so the views (which may not use bolts) can read it from here.
// Tested in Node: test/look/youtube-playlist-setting.test.js.
const { getPlaylistId } = require('../../../bolts/src/youtube-playlist-id/youtube-playlist-id.ts');

const getCleanYoutubePlaylist = (raw: unknown): string => getPlaylistId(raw) || '';

if (typeof module !== 'undefined') module.exports = { getCleanYoutubePlaylist, getPlaylistId };
