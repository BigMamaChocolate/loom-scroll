// caps: none
// Bolts (pure): the vault folder names Loom writes into, one table. Today's names are the defaults, so a vault that
// never changes one behaves as before. A bolt that writes into a folder takes the names as an input (its caller reads
// the settings); this file never reads settings.
// FOLDER_DEFAULTS: key -> today's name (vault-relative, no slashes at the ends)
// getCleanFolder(value) -> the folder as a plain vault path as Obsidian's normalizePath spells it (one slash between
//   names, none at the ends, no-break spaces plain, letters composed NFC), or '' when it is no such path (not a string,
//   empty, going up with .., a drive letter or a network path)
// getFolderNames(given?) -> every key with its name: a saved name that cleans to a path, else the default; a row
//   nobody changed inside a changed parent row follows it (Tucker -> Capture gives Capture/Done)
// getFolderPattern(name, flags?) -> a RegExp for "a note below this folder": /^<name>(\/|$)/
// getAnywherePattern(name, flags?) -> a RegExp for "a note in this folder wherever it sits": /(^|\/)<name>\//
// getDirectPattern(name, flags?) -> a RegExp for "a note directly in this folder": /(^|/)<name>/[^/]+$/ (the last
//   folder of that name in the path counts, so Projects/Archive/Projects/Old.md is directly in Projects)
// getQuotePattern(name) -> a RegExp (any letter case) for a note below the quotes folder, its last s optional
//   (Attachments/Quotes reads Quote and Quotes alike)
// getPoolFolderPattern(folders?) -> a RegExp (any letter case) for a note in the folders whose notes the contradiction
//   and question jobs search: the saved People and Projects folders, Learning, Decisions, Meetings
// getAnyOfPattern(folders) -> a RegExp for a note below any of these folders, from the top of the vault
// getSkippedPattern(names) -> a RegExp for the folders that hold no notes of the user's own words (Inbox, the raw
//   box, tasks, the intake notes and their pictures): today's names give their top folders, a changed name its path
// getTopFolderOf(name) -> the first part of a folder path ('Attachments/Quotes' gives 'Attachments')
// Tested in Node (test/folder-names/folder-names.test.js).
const FOLDER_DEFAULTS = {
  scratch: 'Scratch',
  scratchLetGo: 'Scratch/Let go',
  inboxRaw: 'Inbox/Raw',
  screenshots: 'Screenshots',
  screenshotPictures: 'Attachments/Screenshots',
  screenshotsLetGo: 'Screenshots/Let go',
  voice: 'Voice',
  photos: 'Photos',
  photoPictures: 'Attachments/Photos',
  clips: 'Clips',
  clipPictures: 'Attachments/Clips',
  links: 'Links',
  linkPictures: 'Attachments/Links',
  youtubeNotes: 'Links/YouTube',
  youtubePictures: 'Attachments/Links/YouTube',
  events: 'Events',
  people: 'People',
  projects: 'Projects',
  tasks: 'Tasks',
  daily: 'Daily',
  quotes: 'Attachments/Quotes',
  tucker: 'Tucker',
  tuckerDone: 'Tucker/Done',
  parkInbox: 'Inbox',
  sources: 'Sources',
  zettels: 'Zettels',
  attachments: 'Attachments',
  startHere: 'Start here'
} as const;

// the status a note gets when it is let go: a let-go note is known by this mark, wherever the folders point now
const LET_GO_STATUS = 'let-go';

// a row that sits inside another row: it follows the parent's name until the user gives it a name of its own
const PARENT_KEYS: Partial<Record<keyof typeof FOLDER_DEFAULTS, keyof typeof FOLDER_DEFAULTS>> = {
  scratchLetGo: 'scratch',
  screenshotsLetGo: 'screenshots',
  youtubeNotes: 'links',
  youtubePictures: 'linkPictures',
  tuckerDone: 'tucker'
};

type FolderKey = keyof typeof FOLDER_DEFAULTS;
type FolderNames = Record<FolderKey, string>;
type GivenFolders = Partial<Record<FolderKey, unknown>> | null | undefined;

const OUTSIDE_VAULT = /(^|\/)\.\.(\/|$)|^[A-Za-z]:|^\\\\/;
const EDGE_SLASHES = /^\/+|\/+$/g;
const BACKSLASH = /\\/g;
const SPACE_LOOKALIKES = /[  ]/g;
const SLASH_RUN = /\/{2,}/g;
const REGEXP_SPECIALS = /[.*+?^${}()|[\]\\]/g;

function getCleanFolder(value: unknown): string {
  if (typeof value !== 'string') return '';
  // (the network-path check comes first: its backslashes would become slashes below)
  if (OUTSIDE_VAULT.test(value.trim())) return '';
  const folder = value
    .replace(SPACE_LOOKALIKES, ' ')
    .normalize('NFC')
    .trim()
    .replace(BACKSLASH, '/')
    .replace(SLASH_RUN, '/')
    .replace(EDGE_SLASHES, '')
    .trim();
  return OUTSIDE_VAULT.test(folder) ? '' : folder;
}

/** The default of a row: today's name, or the changed parent's name plus the row's own tail. */
function getFollowedDefault(key: FolderKey, names: Partial<FolderNames>): string {
  const parent = PARENT_KEYS[key];
  const parentName = parent && names[parent];
  if (!parent || !parentName) return FOLDER_DEFAULTS[key];
  return parentName + FOLDER_DEFAULTS[key].slice(FOLDER_DEFAULTS[parent].length);
}

function getFolderNames(given?: GivenFolders): FolderNames {
  const saved: Record<string, unknown> = given && typeof given === 'object' ? given : {};
  const names = {} as FolderNames;
  for (const key of Object.keys(FOLDER_DEFAULTS) as FolderKey[])
    names[key] = getCleanFolder(saved[key]) || getFollowedDefault(key, names);
  return names;
}

const getEscaped = (name: string): string => name.replace(REGEXP_SPECIALS, '\\$&');
const getFolderPattern = (name: string, flags: string = ''): RegExp =>
  new RegExp('^' + getEscaped(name) + '(/|$)', flags);
const getAnywherePattern = (name: string, flags: string = ''): RegExp =>
  new RegExp('(^|/)' + getEscaped(name) + '/', flags);
const getDirectPattern = (name: string, flags: string = ''): RegExp =>
  new RegExp('(^|/)' + getEscaped(name) + '/[^/]+$', flags);
const getQuotePattern = (name: string): RegExp => new RegExp('^' + getEscaped(name.replace(/s$/i, '')) + 's?/', 'i');
const getTopFolderOf = (name: string): string => name.split('/')[0];

/** The folders the contradiction and question jobs search, from the saved names. */
function getPoolFolderPattern(folders?: GivenFolders): RegExp {
  const names = getFolderNames(folders);
  const fixed = ['Learning', 'Decisions?', 'Meetings'];
  return new RegExp('(^|/)(' + [getEscaped(names.people), getEscaped(names.projects), ...fixed].join('|') + ')/', 'i');
}

/** A RegExp for "a note below any of these folders" (each from the top of the vault). */
const getAnyOfPattern = (folders: string[]): RegExp =>
  new RegExp('^(' + [...new Set(folders)].map(getEscaped).join('|') + ')(/|$)');

// the rows whose notes are never the user's own words; the Park folder (parkInbox) is where a Home box park lands
const SKIPPED_KEYS: FolderKey[] = [
  'inboxRaw',
  'tasks',
  'voice',
  'photos',
  'photoPictures',
  'clips',
  'clipPictures',
  'screenshotPictures',
  'linkPictures',
  'youtubePictures',
  'quotes'
];

function getSkippedPattern(names: FolderNames): RegExp {
  const folders = SKIPPED_KEYS.map((key) =>
    names[key] === FOLDER_DEFAULTS[key] ? getTopFolderOf(names[key]) : names[key]
  );
  return getAnyOfPattern([names.parkInbox, ...folders]);
}

if (typeof module !== 'undefined')
  module.exports = {
    FOLDER_DEFAULTS,
    LET_GO_STATUS,
    getCleanFolder,
    getFolderNames,
    getFolderPattern,
    getAnywherePattern,
    getDirectPattern,
    getQuotePattern,
    getAnyOfPattern,
    getPoolFolderPattern,
    getSkippedPattern,
    getTopFolderOf
  };
