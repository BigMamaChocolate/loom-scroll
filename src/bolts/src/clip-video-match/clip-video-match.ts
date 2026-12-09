// caps: none
// Bolts (pure): which liked-video note a YouTube clipping belongs to.
// getVideoNotePath(videoId, notes) -> the path of the note whose youtube key is the id (youtube-link-note), else the
// first note with a youtube.com watch link or a youtu.be link to that video, else null. notes = [{ path, text }].
// Tested in Node (test/clip-video-match/clip-video-match.test.js).
const { getYoutubeId } = require('../youtube-link-note/youtube-link-note.ts');
const { getVideoId } = require('../clip-video-id/clip-video-id.ts');

const WATCH_LINK = /https?:\/\/(?:(?:www\.|m\.|music\.)?youtube\.com\/watch\?|(?:www\.)?youtu\.be\/)[^\s)\]>"']+/gi;

interface VideoNote {
  path: string;
  text: string;
}

const getHasLinkTo = (videoId: string, text: string): boolean =>
  (String(text || '').match(WATCH_LINK) || []).some((link) => getVideoId(link) === videoId);

function getVideoNotePath(videoId: string, notes: VideoNote[]): string | null {
  if (!videoId) return null;
  const keyed = notes.find((note) => getYoutubeId(note.text) === videoId);
  if (keyed) return keyed.path;
  const linked = notes.find((note) => getHasLinkTo(videoId, note.text));
  return linked ? linked.path : null;
}

if (typeof module !== 'undefined') module.exports = { getVideoNotePath };
