// caps: none
// Shuttle: Park with the AI Off, no Obsidian in it. The box makes one note in a folder from settings (default Inbox),
// holding the typed text and the Park tag (default loop). Pure. Tested in Node: shuttle/test/home/park-note.test.js.
//   getCleanPark(raw) -> { folder, tag }: the saved `park` setting, cleaned (tag without the #)
//   getParkNoteText(text, tag) -> the note's text
//   getParkNotePath(folder, stamp, isTaken) -> a free path: <folder>/<stamp>-park.md, then -park-2.md ...

const DEFAULT_PARK = { folder: 'Inbox', tag: 'loop' };
const EDGE_SLASHES = /^\/+|\/+$/g;
const TAG_HASHES = /^#+/;
const SPACES = /\s+/g;

const getTextOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** @returns the park setting with its defaults: the folder the notes go to and the tag they carry (no #) */
function getCleanPark(raw: unknown): { folder: string; tag: string } {
  const saved = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const folder = getTextOf(saved.folder).replace(EDGE_SLASHES, '');
  const tag = getTextOf(saved.tag).replace(TAG_HASHES, '').trim().replace(SPACES, '-');
  return { folder: folder || DEFAULT_PARK.folder, tag: tag || DEFAULT_PARK.tag };
}

/** @returns the text of a parked note: the words, then the tag on its own line */
function getParkNoteText(text: string, tag: string): string {
  return `${text.trim()}\n\n#${tag}\n`;
}

/** @param isTaken whether a path is already a file @returns the first free path of the folder for this stamp */
function getParkNotePath(folder: string, stamp: string, isTaken: (path: string) => boolean): string {
  const base = `${folder}/${stamp}-park`;
  let path = `${base}.md`;
  for (let count = 2; isTaken(path); count++) path = `${base}-${count}.md`;
  return path;
}

if (typeof module !== 'undefined') module.exports = { getCleanPark, getParkNoteText, getParkNotePath };
