// caps: none
// Shuttle: the properties (front matter) a Work note leaves out, read from where the note is filed. A meeting needs
// `type` and `date`, a project and a person need `type`; notes filed by hand or by the engine often have none, so no
// meeting, project or person card ever showed. Property names are also read in any letter case ("Type", "Date").
//   getNotePropertiesFromFolder(path, basename, properties) -> a new properties object; the note's own values win.
//   getNotePropertiesOf(file, properties, settings) -> the same, the Projects and People folders read from the saved
//     folder names (settings.folders), today's names without
// Tested in Node: shuttle/test/home/note-properties-from-folder.test.js.
const { LOOM_SORTING_HINTS } = require('./sorting-hints.ts');
const { getFoldersOf } = require('../look/folders-settings.ts');
const { getFolderNames, getDirectPattern } = require('../../../bolts/src/folder-names/folder-names.ts');

type NoteProperties = Record<string, unknown>;

const LOWERCASE_PROPERTY_NAMES = [
  'type',
  'date',
  'time',
  'project',
  'status',
  'theme',
  'cover',
  'role',
  'aliases',
  'people'
];
const DATE_AT_START = /^(\d{4}-\d{2}-\d{2})/;

function withLowercaseNames(properties: NoteProperties): NoteProperties {
  const result: NoteProperties = Object.assign({}, properties);
  for (const name of Object.keys(properties)) {
    const lowercase = name.toLowerCase();
    const isKnownAlias = lowercase !== name && LOWERCASE_PROPERTY_NAMES.includes(lowercase);
    if (isKnownAlias && result[lowercase] === undefined) result[lowercase] = properties[name];
  }
  return result;
}

/** @returns whether the note sits directly in the folder (wherever it is in the vault), not deeper */
function getIsDirectlyIn(path: string, folder: string): boolean {
  return getDirectPattern(folder, 'i').test(path);
}

/** The type a note's folder and file name say it is, or '' when they say nothing. The Projects and People folders are
 * the saved names (the Folder names page), today's without. */
function getTypeFromFolder(path: string, basename: string, folders?: Record<string, unknown>): string {
  const names = getFolderNames(folders);
  const hints = LOOM_SORTING_HINTS;
  if (hints.meetingFolder.test(path) && hints.datedName.test(basename)) return 'meeting';
  if (getIsDirectlyIn(path, names.projects)) return 'project';
  if (getIsDirectlyIn(path, names.people)) return 'person';
  return '';
}

function getNotePropertiesWith(
  note: { path: string; basename: string },
  properties: NoteProperties | undefined,
  folders?: Record<string, unknown>
): NoteProperties {
  const { path, basename } = note;
  const result = withLowercaseNames(properties || {});
  if (!String(result.type || '').trim()) {
    const typeFromFolder = getTypeFromFolder(path, basename, folders);
    if (typeFromFolder) result.type = typeFromFolder;
  }
  const hasDate = DATE_AT_START.test(String(result.date || ''));
  const dateInName = DATE_AT_START.exec(basename);
  if (String(result.type).toLowerCase() === 'meeting' && !hasDate && dateInName) result.date = dateInName[1];
  return result;
}

function getNotePropertiesFromFolder(path: string, basename: string, properties?: NoteProperties): NoteProperties {
  return getNotePropertiesWith({ path, basename }, properties);
}

function getNotePropertiesOf(
  file: { path: string; basename: string },
  properties: NoteProperties | undefined,
  settings: unknown
): NoteProperties {
  return getNotePropertiesWith(file, properties, getFoldersOf(settings));
}

if (typeof module !== 'undefined') module.exports = { getNotePropertiesFromFolder, getNotePropertiesOf };
