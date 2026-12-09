// caps: none
// Bolts (pure): the YouTube video id inside a clipping's source url.
// getVideoId(url) -> the 11-character id of a youtube.com/watch?v=ID or youtu.be/ID address (extra parameters and a
// fragment are ignored), or null for anything else (another site, a channel page, no text).
// Tested in Node (test/clip-video-id/clip-video-id.test.js).
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOST = /^(?:www\.|m\.|music\.)?youtube\.com$/i;
const SHORT_HOST = /^(?:www\.)?youtu\.be$/i;

function getVideoId(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  let address: URL;
  try {
    address = new URL(url.trim());
  } catch (error) {
    return null;
  }
  let candidate = '';
  if (YOUTUBE_HOST.test(address.hostname) && address.pathname === '/watch') {
    candidate = address.searchParams.get('v') || '';
  } else if (SHORT_HOST.test(address.hostname)) {
    candidate = address.pathname.slice(1).split('/')[0];
  }
  return VIDEO_ID.test(candidate) ? candidate : null;
}

if (typeof module !== 'undefined') module.exports = { getVideoId };
