// caps: none
// Shuttle: the folder and name hints the Sorting check and the folder-typing of notes read (conv.sorting). One copy for
// every vault's conventions table (vault-conventions.ts, vault-conventions-personal.ts), and for the code that has no
// table at hand (note-properties-from-folder.ts).
const LOOM_SORTING_HINTS = {
  meetingFolder: /(^|\/)Meetings\//i,
  projectFolder: /(^|\/)Projects\//i,
  personFolder: /(^|\/)People\//i,
  datedName: /^\d{4}-\d{2}-\d{2}/,
  engineFolders: /^(Zettels|Sources)(\/|$)/
};

if (typeof module !== 'undefined') module.exports = { LOOM_SORTING_HINTS };
