// caps: none
// Bolts (pure): the link a user types by hand into a note's front matter (`youtube:`), for Loom's video card.
// getTypedVideoId(value) -> the 11-character video id of a watch, short or embed link or a bare id, else ''
// getTypedThumbnail(id) -> the thumbnail's address (i.ytimg.com, the only place Loom fetches a video picture from)
// Nothing here signs in, looks up a title or reads likes. Tested in Node (test/youtube-typed-link/).
const VIDEO_ID = '[\\w-]{11}';
const BARE = new RegExp('^' + VIDEO_ID + '$');
const LINKED = new RegExp(
  '^https?://(?:(?:www\\.|m\\.)?youtube(?:-nocookie)?\\.com/(?:watch\\?(?:[^#]*&)?v=|embed/|shorts/)|youtu\\.be/)(' +
    VIDEO_ID +
    ')(?![\\w-])'
);

function getTypedVideoId(value: unknown): string {
  const text = String(value === undefined || value === null ? '' : value).trim();
  if (BARE.test(text)) return text;
  const found = LINKED.exec(text);
  return found ? found[1] : '';
}

const getTypedThumbnail = (videoId: string): string => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

const getTypedWatchUrl = (videoId: string): string => `https://www.youtube.com/watch?v=${videoId}`;

if (typeof module !== 'undefined') module.exports = { getTypedVideoId, getTypedThumbnail, getTypedWatchUrl };
