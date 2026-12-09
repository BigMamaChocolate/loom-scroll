// caps: none
// The one table of intake types: every door that writes an inbox record has one row, and the kind lists and the media
// maps are worked out from it. Pure; requires only the folder-names table, a leaf (inbox-record and others require
// this, so it must stay a leaf too).
// INTAKE_TYPES: rows { kind, titleWord, notesDir?, mediaDir?, mediaByMonth?, noteEnding?, extraFiles?, isMedia?,
//   isLink?, isLater?, isScreenshot?, cardWord?, reviewWord? } in door order; INTAKE_BY_KIND: the same rows by kind
// titleWord: the word a note with no words is named by; notesKey / mediaKey: the folder-names rows its note and media
//   go to; notesDir / mediaDir: those rows' names as today's defaults (none: Screenshots);
//   mediaByMonth: the media folder has a YYYY-MM folder inside; noteEnding: the engine copy's file ending (none:
//   screenshot); extraFiles(taken): the files that come with an intake (none: its picture, <taken>-shot.jpg)
// cardWord / reviewWord: the words the review card tag and the review window title use (shot and voice only)
// getIntakeDirs(kind, folders?) -> { notesDir, mediaDir?, picturesDir } by the saved folder names (a missing name is
//   today's): where that kind's note goes, where its media goes (photo, clip) and where a screenshot's picture goes
// getIntakeFolders(folders?) -> the top folders the intake rows own, by the saved folder names
// INBOX_KINDS (every kind), MEDIA_KINDS (photo, clip), LINK_KINDS (link), LATER_KINDS (nothing files them yet)
// SCREENSHOT_KINDS (shot: the ones the sort batch deals), INTAKE_FOLDERS (the top folders the intake rows own)
// MEDIA_NOTES_DIR / MEDIA_DIR / MEDIA_TITLE_WORD: by media kind, the note folder, the media folder and the title word
// Tested in Node (test/intake-types/intake-types.test.js).
const { FOLDER_DEFAULTS, getFolderNames, getTopFolderOf } = require('../folder-names/folder-names.ts');

type IntakeKind = 'shot' | 'voice' | 'photo' | 'clip' | 'link' | 'park' | 'tucker' | 'like';
type FolderKey = keyof typeof FOLDER_DEFAULTS;
interface IntakeRow {
  kind: IntakeKind;
  titleWord: string;
  notesKey?: FolderKey;
  mediaKey?: FolderKey;
  mediaByMonth?: true;
  noteEnding?: string;
  extraFiles?: (taken: string) => string[];
  isMedia?: true;
  isLink?: true;
  isLater?: true;
  isScreenshot?: true;
  cardWord?: string;
  reviewWord?: string;
}
interface IntakeType extends IntakeRow {
  notesDir?: string;
  mediaDir?: string;
}

const INTAKE_ROWS: IntakeRow[] = [
  { kind: 'shot', titleWord: 'Screenshot', isScreenshot: true, cardWord: 'New screenshot', reviewWord: 'screenshot' },
  {
    kind: 'voice',
    titleWord: 'Voice note',
    notesKey: 'voice',
    noteEnding: 'voice',
    cardWord: 'Voice note',
    reviewWord: 'voice note'
  },
  {
    kind: 'photo',
    titleWord: 'Photo',
    notesKey: 'photos',
    mediaKey: 'photoPictures',
    mediaByMonth: true,
    extraFiles: (taken) => [`${taken}-photo.jpg`],
    isMedia: true
  },
  {
    kind: 'clip',
    titleWord: 'Clip',
    notesKey: 'clips',
    mediaKey: 'clipPictures',
    extraFiles: (taken) => [`${taken}-clip.jpg`, `${taken}-clip.mp4`],
    isMedia: true
  },
  { kind: 'link', titleWord: 'Screenshot', extraFiles: () => [], isLink: true },
  { kind: 'park', titleWord: 'Screenshot', isLater: true },
  { kind: 'tucker', titleWord: 'Screenshot', isLater: true },
  { kind: 'like', titleWord: 'Screenshot', isLater: true }
];
const INTAKE_TYPES: IntakeType[] = INTAKE_ROWS.map((row) => ({
  ...row,
  ...(row.notesKey ? { notesDir: FOLDER_DEFAULTS[row.notesKey] } : {}),
  ...(row.mediaKey ? { mediaDir: FOLDER_DEFAULTS[row.mediaKey] } : {})
}));
const INTAKE_BY_KIND: Record<string, IntakeType> = Object.fromEntries(INTAKE_TYPES.map((row) => [row.kind, row]));

const getKindsWhere = (test: (row: IntakeType) => boolean): string[] =>
  INTAKE_TYPES.filter(test).map((row) => row.kind);
const mapOfMedia = (pick: (row: IntakeType) => string | undefined): Record<string, string> =>
  Object.fromEntries(INTAKE_TYPES.filter((row) => row.isMedia).map((row) => [row.kind, pick(row) as string]));

const INBOX_KINDS = getKindsWhere(() => true);
const MEDIA_KINDS = getKindsWhere((row) => !!row.isMedia);
const LINK_KINDS = getKindsWhere((row) => !!row.isLink);
const LATER_KINDS = getKindsWhere((row) => !!row.isLater);
const SCREENSHOT_KINDS = getKindsWhere((row) => !!row.isScreenshot);
const getIntakeFolders = (folders?: unknown): string[] => {
  const names = getFolderNames(folders);
  const keys = INTAKE_ROWS.flatMap((row) => [row.notesKey, row.mediaKey]).filter(Boolean) as FolderKey[];
  return [...new Set(keys.map((key) => getTopFolderOf(names[key])))];
};
const INTAKE_FOLDERS = getIntakeFolders();

/** Where one kind files: its note folder, its media folder (photo, clip) and where a screenshot's picture goes. */
function getIntakeDirs(kind: string, folders?: unknown) {
  const names = getFolderNames(folders);
  const row: IntakeRow = (INTAKE_BY_KIND[kind] || INTAKE_BY_KIND.shot) as IntakeRow;
  return {
    notesDir: row.notesKey ? names[row.notesKey] : names.screenshots,
    mediaDir: row.mediaKey ? names[row.mediaKey] : undefined,
    picturesDir: names.screenshotPictures
  };
}
const MEDIA_NOTES_DIR = mapOfMedia((row) => row.notesDir);
const MEDIA_DIR = mapOfMedia((row) => row.mediaDir);
const MEDIA_TITLE_WORD = mapOfMedia((row) => row.titleWord);

if (typeof module !== 'undefined')
  module.exports = {
    INTAKE_TYPES,
    INTAKE_BY_KIND,
    LINK_KINDS,
    INBOX_KINDS,
    MEDIA_KINDS,
    LATER_KINDS,
    SCREENSHOT_KINDS,
    INTAKE_FOLDERS,
    getIntakeFolders,
    getIntakeDirs,
    MEDIA_NOTES_DIR,
    MEDIA_DIR,
    MEDIA_TITLE_WORD
  };
