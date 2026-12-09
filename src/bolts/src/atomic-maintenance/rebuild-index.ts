// caps: none
// Bolts (thin wrapper over the vault adapter): Rebuild the index. Drops every cache file of the notes index (its note
// list and vectors, kept in `dir`) and builds a new index from the notes folder. The notes are the truth, so this costs
// time, never a note. The filer's progress file lives in its own folder and is left alone. Port of `reindex`.
// rebuildIndex({ adapter, dir, makeIndex }) -> { index, size, scale, embedded }
//   makeIndex(): a fresh createAtomicIndex over the same folders; the caller keeps the returned index
// Tested in Node (test/atomic-maintenance/rebuild-index.test.js).

/** Removes the files directly in `dir`; a folder that is not there has nothing to remove. */
async function dropCacheFiles(adapter: any, dir: string): Promise<void> {
  let listing: { files: string[] };
  try {
    listing = await adapter.list(dir);
  } catch (error) {
    return;
  }
  for (const path of listing.files) await adapter.remove(path);
}

async function rebuildIndex(options: { adapter: any; dir: string; makeIndex: () => any }) {
  await dropCacheFiles(options.adapter, options.dir);
  const index = options.makeIndex();
  const result = await index.sync();
  return { index, size: index.size(), scale: result.scale, embedded: result.embedded };
}

if (typeof module !== 'undefined') module.exports = { rebuildIndex };
