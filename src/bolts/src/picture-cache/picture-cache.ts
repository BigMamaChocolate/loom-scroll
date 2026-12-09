// caps: notes-read, notes-write
// Bolts (rules) job `picture-cache` (kind picture-cache; no mapper reads it): small copies of the pictures Home shows,
// made ahead of the scroll and kept on disk, so the first scroll never decodes a full photo and a restart keeps them.
// Works through ctx.pictures, a port the wire hands in (absent in a build without the cache: the job does nothing):
//   { maxPx, list() -> [{ path, mtime }] (the pictures cards carry), loadIndex(), saveIndex(index), read(path) ->
//   ArrayBuffer | null, make(buffer, { path, maxPx }) -> ArrayBuffer (the small copy's bytes), writeFile(name, bytes),
//   removeFile(name) }.
// The index is { [picture path]: { mtime, file } }; file is null for a picture that could not be made (not tried again
// until its mtime changes). A run first drops the entries whose picture is gone or changed (their files are deleted),
// then makes at most 30 pictures not yet cached (gif and svg never);
// the index is saved only when the run changed it. Wakes: day-started and note-changed.
// getCacheName(path, mtime, ext) -> file name; getCacheExtension(path) -> 'png' | 'jpg' | null; getPrunedIndex(index,
// sources) -> { index, doomed }.
// Tested in Node: bolts/test/picture-cache/picture-cache.test.js.
// kit requires (dev/tools/to-modules.js)
const { loomHash } = require('../hash/hash.ts');

const PICTURES_PER_RUN = 30;
const NOT_CACHED = new Set(['gif', 'svg']);

type IndexEntry = { mtime: number; file: string | null };
type Index = Record<string, IndexEntry>;
type Source = { path: string; mtime: number };

/** The cache file for a picture: its path and mtime in the name, so a changed picture is another file. */
function getCacheName(path: string, mtime: number, ext: string): string {
  return loomHash(path) + '-' + loomHash(path + '@' + mtime) + '.' + ext;
}

/** The kind of copy made: png stays png, other still pictures become jpg; gif and svg are never cached (null). */
function getCacheExtension(path: string): 'png' | 'jpg' | null {
  const ext = (path.split('.').pop() || '').toLowerCase();
  if (NOT_CACHED.has(ext)) return null;
  return ext === 'png' ? 'png' : 'jpg';
}

/** The index without the entries whose picture is gone or has another mtime, and the files those entries held. */
function getPrunedIndex(index: Index, sources: Source[]): { index: Index; doomed: string[] } {
  const mtimes = new Map(sources.map((source) => [source.path, source.mtime]));
  const kept: Index = {};
  const doomed: string[] = [];
  for (const [path, entry] of Object.entries(index)) {
    if (mtimes.get(path) === entry.mtime) kept[path] = entry;
    else if (entry.file) doomed.push(entry.file);
  }
  return { index: kept, doomed };
}

/** Whether the run changed the index (a run that changed nothing does not write index.json again). */
function getIndexChanged(before: Index, after: Index): boolean {
  return JSON.stringify(before) !== JSON.stringify(after);
}

/** Make and write the copy of one picture; the index entry says what came of it (file null: could not be made). */
async function makeCopy(port: any, source: Source, ext: string): Promise<IndexEntry> {
  try {
    const buffer = await port.read(source.path);
    if (!buffer) return { mtime: source.mtime, file: null };
    const bytes = await port.make(buffer, { path: source.path, maxPx: port.maxPx });
    const file = getCacheName(source.path, source.mtime, ext);
    await port.writeFile(file, bytes);
    return { mtime: source.mtime, file };
  } catch {
    return { mtime: source.mtime, file: null };
  }
}

const loomJobPictureCache = {
  id: 'picture-cache',
  version: 1,
  by: 'rules' as const,
  fresh: 'live' as const,
  kinds: ['picture-cache'],
  wakes: ['day-started', 'note-changed'] as any[],
  cap: 1,
  caps: ['notes-read', 'notes-write'],
  reads: (note: { path: string }) => /\.md$/i.test(note.path) && !note.path.startsWith('.'),
  async run(ctx: any): Promise<unknown[]> {
    const port = ctx.pictures;
    if (!port) return [];
    const sources: Source[] = await port.list();
    const loaded: Index = await port.loadIndex();
    const { index, doomed } = getPrunedIndex(loaded, sources);
    for (const file of doomed) await port.removeFile(file);
    const todo = sources
      .filter((source) => !index[source.path] && getCacheExtension(source.path))
      .slice(0, PICTURES_PER_RUN);
    for (const source of todo)
      index[source.path] = await makeCopy(port, source, getCacheExtension(source.path) as string);
    if (getIndexChanged(loaded, index)) await port.saveIndex(index);
    return [];
  }
};

if (typeof module !== 'undefined')
  module.exports = { loomJobPictureCache, getCacheName, getCacheExtension, getPrunedIndex, PICTURES_PER_RUN };
