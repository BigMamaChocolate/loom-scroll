// caps: none
// Shuttle: the conventions the jobs get, with the vault folder names read live from the plugin's settings (the Folder
// names page), so a changed name reaches every job that reads notes by folder at the next read.
// getConvWithFolders(conv, plugin) -> a copy of conv whose
//   folders          = every folder name (getFoldersOf: the saved name, else today's)
//   sourcesFolder    = the filing Sources folder (the scroll leaves it out)
//   skippedFolders   = the folders that hold no notes of the user's own words (the raw box, Inbox, tasks, the intake
//                      notes and their pictures), when conv has them
//   quoteFolder      = the quotes folder (Quote and Quotes alike), when conv has one
//   screenshot       = the Screenshots folder, when conv has one
//   zettel           = the notes folder of the filing setting, when conv has one
//   sorting          = the project, people and engine folders (filing: notes and sources), when conv has them
// Meetings and the Start here note are fixed names and stay as conv has them. Tested in Node:
// test/home/folders-conv.test.js.
const {
  getAnywherePattern,
  getAnyOfPattern,
  getQuotePattern,
  getSkippedPattern
} = require('../../../bolts/src/folder-names/folder-names.ts');
const { getFoldersOf } = require('../look/folders-settings.ts');
const { getWhCleanFiling } = require('../look/filing-settings.ts');

type Settings = { settings?: { folders?: unknown; filing?: unknown; park?: unknown } };

/** The folder hints of the sorting check, from the saved names (the meetings folder is a fixed name). */
function getSortingOf(sorting: any, names: Record<string, string>, filing: Record<string, string>): any {
  return {
    ...sorting,
    projectFolder: getAnywherePattern(names.projects, 'i'),
    personFolder: getAnywherePattern(names.people, 'i'),
    engineFolders: getAnyOfPattern([filing.notesFolder, filing.sourcesFolder])
  };
}

function getWired(conv: any, plugin: Settings): any {
  const names = getFoldersOf(plugin.settings);
  const filing = getWhCleanFiling(plugin.settings && plugin.settings.filing);
  const wired: any = { folders: names, sourcesFolder: filing.sourcesFolder };
  if (conv.skippedFolders) wired.skippedFolders = getSkippedPattern(names);
  if (conv.quoteFolder) wired.quoteFolder = getQuotePattern(names.quotes);
  if (conv.screenshot) wired.screenshot = { ...conv.screenshot, folder: getAnywherePattern(names.screenshots) };
  if (conv.zettel) wired.zettel = { ...conv.zettel, folder: getAnywherePattern(filing.notesFolder, 'i') };
  if (conv.sorting) wired.sorting = getSortingOf(conv.sorting, names, filing);
  return wired;
}

function getConvWithFolders(conv: object, plugin: Settings): any {
  const wired = Object.defineProperties({}, Object.getOwnPropertyDescriptors(conv));
  const cache: { key: string; value: any } = { key: '', value: null };
  const getCached = (): any => {
    const saved = plugin.settings;
    const key = JSON.stringify([saved && saved.folders, saved && saved.filing, saved && saved.park]);
    if (key !== cache.key || !cache.value) Object.assign(cache, { key, value: getWired(conv, plugin) });
    return cache.value;
  };
  for (const field of [
    'folders',
    'sourcesFolder',
    'skippedFolders',
    'quoteFolder',
    'screenshot',
    'zettel',
    'sorting'
  ]) {
    if (field !== 'folders' && field !== 'sourcesFolder' && !(field in conv)) continue;
    Object.defineProperty(wired, field, { enumerable: true, configurable: true, get: () => getCached()[field] });
  }
  return wired;
}

if (typeof module !== 'undefined') module.exports = { getConvWithFolders };
