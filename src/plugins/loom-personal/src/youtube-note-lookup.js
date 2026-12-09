// caps: notes-read
// The lookup the YouTube likes hand to the filing bolt: findNoteByVideoId(id) -> the path of the note whose front
// matter records `youtube: <id>` (any folder, any name), or null. Read from Obsidian's metadata cache, in memory:
// no note is opened and nothing is listed. The id is compared as text, as the note records it after the colon.
// makeNoteLookup(app) -> findNoteByVideoId
// Tested in Node (test/youtube-note-lookup.test.js).
const ID_KEY = 'youtube';

function makeNoteLookup(app) {
  return (videoId) => {
    const wanted = String(videoId || '').trim();
    if (!wanted) return null;
    for (const file of app.vault.getMarkdownFiles()) {
      const front = app.metadataCache.getFileCache(file)?.frontmatter;
      const recorded = front && front[ID_KEY];
      if (recorded !== undefined && recorded !== null && String(recorded).trim() === wanted) return file.path;
    }
    return null;
  };
}

if (typeof module !== 'undefined') module.exports = { makeNoteLookup };
