// caps: none
// Bolts (model): the text of the notes read this session, so a note that several jobs read (and that every edit
// elsewhere in the vault would have them read again) is read from the vault once.
// makeTextCache(maxChars?) -> { get(path, mtime), set(path, { mtime, text, hash }), drop(path), size() }
//   get(path, mtime) -> { mtime, text, hash } | undefined: the entry only while the note's mtime is the one it was set
//   at (a note that changed has another mtime, so it misses).
//   set(path, entry): keeps the entry (replacing that path's). When the texts held pass maxChars the ones set longest
//   ago go first; a single text longer than maxChars is not kept.
//   drop(path): forgets the path (the caller saw it modified, renamed or deleted).
//   size(): how many characters are held.
// Pure: the caller says which mtime a text belongs to and when a note changed.
interface CachedText {
  mtime: number;
  text: string;
  hash: string;
}

const DEFAULT_MAX_CHARS = 24000000; // (about 24 to 48 MB of strings: a 5,000-note vault of ordinary notes fits whole)

function makeTextCache(maxChars: number = DEFAULT_MAX_CHARS) {
  const entries = new Map<string, CachedText>();
  let held = 0;

  function drop(path: string): void {
    const entry = entries.get(path);
    if (!entry) return;
    held -= entry.text.length;
    entries.delete(path);
  }

  // (a Map lists its keys oldest first, and a set path is deleted and added again, so the oldest set goes first)
  function makeRoom(): void {
    for (const path of Array.from(entries.keys())) {
      if (held <= maxChars) return;
      drop(path);
    }
  }

  function set(path: string, entry: CachedText): void {
    drop(path);
    if (entry.text.length > maxChars) return;
    entries.set(path, entry);
    held += entry.text.length;
    makeRoom();
  }

  function get(path: string, mtime: number): CachedText | undefined {
    const entry = entries.get(path);
    return entry && entry.mtime === mtime ? entry : undefined;
  }

  return { get, set, drop, size: () => held };
}

if (typeof module !== 'undefined') module.exports = { makeTextCache };
