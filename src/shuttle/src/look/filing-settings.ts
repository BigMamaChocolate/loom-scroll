// caps: none
// Shuttle: the saved `filing` setting of Loom Personal: the three vault folders atomic filing uses (inbox, notes,
// sources) and the Tuning page's values. Pure; look-settings.ts lists it as a known key.
//   getWhFilingDefaults() -> { inboxFolder: 'Inbox/Raw', notesFolder: 'Zettels', sourcesFolder: 'Sources', tuning: {} }
//   getWhCleanFiling(raw) -> the same shape: a folder is a plain vault path (trimmed, no outer slashes, no "..", no
//     drive letter); anything else falls back to its default; tuning goes through the Tuning page's own cleaner
// Tested in Node: test/look/filing-settings.test.js.
const { getCleanFolder } = require('../../../bolts/src/folder-names/folder-names.ts');
const { cleanTuning } = require('../../../bolts/src/atomic-maintenance/tuning-settings.ts');

const FOLDER_KEYS = [
  ['inboxFolder', 'Inbox/Raw'],
  ['notesFolder', 'Zettels'],
  ['sourcesFolder', 'Sources']
];

function getWhFilingDefaults() {
  return { inboxFolder: 'Inbox/Raw', notesFolder: 'Zettels', sourcesFolder: 'Sources', tuning: {} };
}

function getWhCleanFiling(raw: any) {
  const defaults = getWhFilingDefaults();
  const result = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const folders: Record<string, string> = {};
  for (const [key, fallback] of FOLDER_KEYS) folders[key] = getCleanFolder(result[key]) || fallback;
  const tuning = result.tuning && typeof result.tuning === 'object' ? cleanTuning(result.tuning).clean : {};
  return { ...defaults, ...folders, tuning };
}

if (typeof module !== 'undefined') module.exports = { getWhFilingDefaults, getWhCleanFiling };
