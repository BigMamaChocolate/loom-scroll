// caps: none
// Shuttle: the `clips` setting (data.json key clips): where the Obsidian Web Clipper saves its notes.
// getCleanClips(raw) -> { folder }: the folder as a vault path without slashes at its ends (backslashes become
// slashes); blank or not a string means the default, "Clippings". Tested in Node: test/look/clips-settings.test.js.
const DEFAULT_CLIPS_FOLDER = 'Clippings';

function getCleanClips(raw: unknown): { folder: string } {
  const folder = raw && typeof raw === 'object' ? (raw as { folder?: unknown }).folder : undefined;
  const cleaned =
    typeof folder === 'string'
      ? folder
          .trim()
          .replace(/\\/g, '/')
          .replace(/^\/+|\/+$/g, '')
          .trim()
      : '';
  return { folder: cleaned || DEFAULT_CLIPS_FOLDER };
}

if (typeof module !== 'undefined') module.exports = { getCleanClips, DEFAULT_CLIPS_FOLDER };
