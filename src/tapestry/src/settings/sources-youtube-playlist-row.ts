// caps: none
// Tapestry (view): the YouTube playlist row of the YouTube block: one field for a playlist link or id, the line that
// says what Loom reads, and a plain line (nothing saved) when the text is not a playlist. Works the same on a phone.
// drawPlaylistRow(tab, body) -> draws the row; the controller (tab.plugin.youtube) gives bringInPlaylist()
// Tested in Node: tapestry/test/settings/sources-youtube-playlist-row.test.js.
const { getPlaylistId } = require('../../../shuttle/src/look/youtube-playlist-setting.ts');
const { drawHint, drawBox, drawFieldRow } = require('./page-controls.ts');

const ROW_LABEL = 'YouTube playlist';
const ROW_PLACEHOLDER = 'Playlist link or id';
const ROW_HINT =
  'Loom sees only the first 15 videos of a public or unlisted playlist, so add new videos to the top of the ' +
  'playlist. In YouTube, choose "Add new videos to top" for it.';
const NOT_A_PLAYLIST = 'That is not a YouTube playlist link or id.';

/** Saves the bare id of what was typed and brings the playlist in; text that is no playlist saves nothing. */
function saveTyped(tab: any, line: any, text: string): void {
  const typed = String(text || '').trim();
  const playlistId = typed ? getPlaylistId(typed) : '';
  if (playlistId === null) return line.setText(NOT_A_PLAYLIST);
  line.setText('');
  tab.save({ youtubePlaylist: playlistId });
  if (playlistId) tab.plugin.youtube.bringInPlaylist();
}

function drawPlaylistRow(tab: any, body: any): void {
  const line = drawHint(body, '');
  line.setAttribute('role', 'status');
  line.setAttribute('aria-live', 'polite');
  drawFieldRow(drawBox(body), {
    label: ROW_LABEL,
    value: tab.plugin.settings.youtubePlaylist || '',
    placeholder: ROW_PLACEHOLDER,
    key: 'yt-playlist',
    onChange: (text) => saveTyped(tab, line, text)
  });
  drawHint(body, ROW_HINT);
}

if (typeof module !== 'undefined') module.exports = { drawPlaylistRow };
