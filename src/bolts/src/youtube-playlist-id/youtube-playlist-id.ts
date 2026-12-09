// caps: none
// Bolts (pure): turns what a person typed or pasted into the bare id of a public YouTube playlist, and builds the
// address of that playlist's feed. Anything that is not a playlist id or a YouTube link with one gives null.
// getPlaylistId(input) -> 'PL...' | 'UU...' | null
// getFeedUrl(playlistId) -> the feed address (no sign-in is needed to read it)
// Tested in Node (test/youtube-playlist-id/youtube-playlist-id.test.js).
const ID_PATTERN = /^(?:PL|UU)[A-Za-z0-9_-]{10,}$/; // the lists that have a public feed (Liked and Watch later do not)
const LINK_PATTERN = /^(?:https?:\/\/)?(?:(?:www\.|m\.|music\.)?youtube\.com|youtu\.be)\/[^?#]*\?([^#]*)/i;
const LIST_KEY = 'list';
const FEED_ADDRESS = 'https://www.youtube.com/feeds/videos.xml';

function getListValue(link: string): string {
  const found = LINK_PATTERN.exec(link);
  return found ? new URLSearchParams(found[1]).get(LIST_KEY) || '' : '';
}

function getPlaylistId(input: unknown): string | null {
  const text = String(input === undefined || input === null ? '' : input).trim();
  const candidate = ID_PATTERN.test(text) ? text : getListValue(text);
  return ID_PATTERN.test(candidate) ? candidate : null;
}

const getFeedUrl = (playlistId: string): string => `${FEED_ADDRESS}?playlist_id=${encodeURIComponent(playlistId)}`;

if (typeof module !== 'undefined') module.exports = { getPlaylistId, getFeedUrl };
