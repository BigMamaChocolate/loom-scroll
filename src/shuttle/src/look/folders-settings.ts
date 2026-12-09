// caps: none
// Shuttle: the saved `folders` setting: only the vault folder names the user changed (today's names are the defaults
// in bolts/src/folder-names, so a vault that changed none holds {}). Pure; look-settings.ts and pages-settings.ts list
// it as a known key. The raw box (Inbox/Raw) is the Folders page of filing's own setting (filing.inboxFolder), so it
// is never kept here.
//   FOLDER_DEFAULTS: key -> today's name (the bolts' table, passed on for the settings page)
//   getWhCleanFolders(raw) -> { key: name } of the changed names that are plain vault paths
//   getFoldersOf(settings) -> every key with its name (the bolts' ctx.folders): saved name, else today's name
//   getWhCleanScratchPagePath(value) -> where the Scratch page lives: a vault path to a .md note, never absolute and
//     never going up, else Scratch.md (the one default every place that reads the page uses)
//   getScratchPageOf(settings) -> the saved Scratch page path (scratchPagePath), cleaned, a leading slash taken off;
//     Scratch.md without one
//   getWhCleanHubFolder(value) -> the "Hub folder" setting (an absolute folder on this PC): the typed path, '' = off,
//     or undefined when it was never set (the one moment a _hub folder beside the vault is adopted, see bolts hub.ts)
//   getWhCleanShotsFolder(value) -> the "Phone screenshots folder (desktop)" setting: the typed path, '' = the default
//     folder built from this vault's name (bolts pick-up-icloud-screenshots.ts)
//   getFolderPatch(settings, key, text) -> { folders } to save after the row for `key` was typed, or null when the key
//     has no row of its own (the raw box, a stranger); an empty or today's name takes the row back to its default
// Tested in Node: test/look/folders-settings.test.js.
const { FOLDER_DEFAULTS, getCleanFolder, getFolderNames } = require('../../../bolts/src/folder-names/folder-names.ts');

const RAW_BOX_KEY = 'inboxRaw';
const DEFAULT_SCRATCH_PAGE = 'Scratch.md';

const getRecord = (raw: unknown): Record<string, any> =>
  raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, any>) : {};

// rows whose name is another setting's own folder (the filing folders and the Park folder), never kept in `folders`
const OTHER_SETTING_KEYS: string[] = [RAW_BOX_KEY, 'sources', 'zettels', 'parkInbox'];

const getIsOwnKey = (key: string): boolean => key in FOLDER_DEFAULTS && !OTHER_SETTING_KEYS.includes(key);

function getWhCleanFolders(raw: unknown): Record<string, string> {
  const saved = getRecord(raw);
  const kept: Record<string, string> = {};
  for (const key of Object.keys(FOLDER_DEFAULTS)) {
    const name = getIsOwnKey(key) ? getCleanFolder(saved[key]) : '';
    // (a row inside a changed row is kept when it differs from where it would follow to, even if it is today's name)
    if (name && name !== getFolderNames(kept)[key as keyof typeof FOLDER_DEFAULTS]) kept[key] = name;
  }
  return kept;
}

function getFoldersOf(settings: unknown) {
  const saved = getRecord(settings);
  const filing = getRecord(saved.filing);
  return getFolderNames({
    ...getWhCleanFolders(saved.folders),
    [RAW_BOX_KEY]: filing.inboxFolder,
    sources: filing.sourcesFolder,
    zettels: filing.notesFolder,
    parkInbox: getRecord(saved.park).folder
  });
}

function getWhCleanHubFolder(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() : undefined;
}

const getWhCleanShotsFolder = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const NOTE_ENDING = /\.md$/i;
const GOING_UP = /(^|\/)\.\.(\/|$)/;
const DRIVE_LETTER = /^[a-z]:/i;

function getWhCleanScratchPagePath(value: unknown): string {
  if (typeof value !== 'string' || !NOTE_ENDING.test(value) || value.startsWith('/')) return DEFAULT_SCRATCH_PAGE;
  const isInside = !GOING_UP.test(value) && !DRIVE_LETTER.test(value) && !value.includes('\\');
  return isInside ? value : DEFAULT_SCRATCH_PAGE;
}

// (a typed leading slash is no fault: the vault call's normalizePath takes it off, as it did before this setting)
const LEADING_SLASHES = /^\/+/;

function getScratchPageOf(settings: unknown): string {
  const saved = getRecord(settings).scratchPagePath;
  return getWhCleanScratchPagePath(typeof saved === 'string' ? saved.replace(LEADING_SLASHES, '') : saved);
}

function getFolderPatch(settings: unknown, key: string, text: string): { folders: Record<string, string> } | null {
  if (!getIsOwnKey(key)) return null;
  const folders = getWhCleanFolders(getRecord(settings).folders);
  const typed = String(text || '').trim();
  const name = getCleanFolder(typed);
  if (typed && !name) return { folders }; // (not a path inside the vault: the row stays as it was)
  return { folders: getWhCleanFolders({ ...folders, [key]: name }) };
}

if (typeof module !== 'undefined')
  module.exports = {
    FOLDER_DEFAULTS,
    DEFAULT_SCRATCH_PAGE,
    getWhCleanFolders,
    getWhCleanHubFolder,
    getWhCleanShotsFolder,
    getFoldersOf,
    getWhCleanScratchPagePath,
    getScratchPageOf,
    getFolderPatch
  };
