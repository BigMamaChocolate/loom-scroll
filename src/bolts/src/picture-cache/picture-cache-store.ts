// caps: notes-read, notes-write
// Bolts: the picture cache's folder on disk (inside the plugin's own folder, never the notes tree, so Obsidian does
// not index it): the small copies and index.json ({ [picture path]: { mtime, file } }).
// makePictureCacheStore(adapter, directory) -> { index(), load(), save(index), writeFile(name, bytes),
// removeFile(name), urlOf(path, mtime), keep(path, { mtime, ext }, bytes), markBad(path) }
//   keep writes one copy made on the spot (a card showed a picture before the job reached it) and records it.
//   adapter = Obsidian's vault adapter shape: { exists, read, write, writeBinary, remove, mkdir, getResourcePath }
//   load() reads index.json once per session, later calls give the index held in memory.
//   index() is the index as last loaded or saved, at once (urlOf is synchronous: a card's picture does not wait).
//   urlOf gives the adapter's url of the cached file while the picture's mtime is the one it was made at; undefined
//   for a miss and for a picture that could not be made. A broken index.json loads as empty (all made again).
// kit requires (dev/tools/to-modules.js)
// Tested in Node: bolts/test/picture-cache/picture-cache-store.test.js.
const { getCacheName } = require('./picture-cache.ts');

type StoreIndex = Record<string, { mtime: number; file: string | null }>;

/** Mark every entry whose file is not here (an index synced from another device names files this one lacks). */
async function markMissing(args: {
  adapter: any;
  root: string;
  index: StoreIndex;
  untrusted: Set<string>;
}): Promise<void> {
  const { adapter, root, index, untrusted } = args;
  await Promise.all(
    Object.keys(index).map(async (path) => {
      const { file } = index[path];
      try {
        if (file && !(await adapter.exists(root + '/' + file))) untrusted.add(path);
      } catch {
        untrusted.add(path);
      }
    })
  );
}

function makePictureCacheStore(adapter: any, directory: string) {
  const root = directory.replace(/\/+$/, '');
  let held: StoreIndex = {};
  // (files the index names that are not on this device, and copies that failed to show: not handed out this session)
  const untrusted = new Set<string>();

  const makeFolder = async (): Promise<void> => {
    if (!(await adapter.exists(root))) await adapter.mkdir(root);
  };

  // (a save waits for a load in flight, so the load finishing never undoes it)
  let loading: Promise<unknown> = Promise.resolve();

  // (index.json is read, and its files checked, once per session; later loads answer from memory, which save and keep
  // keep current. A file deleted outside Loom is noticed at the next start, or when its picture changes.)
  let firstRead: Promise<StoreIndex> | null = null;

  async function load(): Promise<StoreIndex> {
    if (!firstRead) {
      firstRead = readIndex();
      loading = firstRead;
    }
    await firstRead;
    return held;
  }

  async function readIndex(): Promise<StoreIndex> {
    try {
      held = (await adapter.exists(root + '/index.json')) ? JSON.parse(await adapter.read(root + '/index.json')) : {};
    } catch {
      held = {};
    }
    await markMissing({ adapter, root, index: held, untrusted });
    return held;
  }

  async function save(next: StoreIndex): Promise<void> {
    await loading;
    held = next;
    await makeFolder();
    await adapter.write(root + '/index.json', JSON.stringify(next));
  }

  async function writeFile(name: string, bytes: ArrayBuffer): Promise<void> {
    await makeFolder();
    await adapter.writeBinary(root + '/' + name, bytes);
  }

  async function removeFile(name: string): Promise<void> {
    if (await adapter.exists(root + '/' + name)) await adapter.remove(root + '/' + name);
  }

  function getUrlOf(path: string, mtime: number): string | undefined {
    const entry = held[path];
    if (untrusted.has(path)) return undefined;
    return entry && entry.file && entry.mtime === mtime ? adapter.getResourcePath(root + '/' + entry.file) : undefined;
  }

  // (saves go one after the other, so two copies kept together both reach index.json)
  let saving: Promise<void> = Promise.resolve();
  async function keep(path: string, made: { mtime: number; ext: string }, bytes: ArrayBuffer): Promise<void> {
    const { mtime } = made;
    const file = getCacheName(path, mtime, made.ext);
    await writeFile(file, bytes);
    held = { ...held, [path]: { mtime, file } };
    untrusted.delete(path);
    saving = saving.then(() => save(held));
    await saving;
  }

  /** A copy that failed to show on this device: not handed out again until it is made anew. */
  const markBad = (path: string): void => {
    untrusted.add(path);
  };

  return { index: () => held, load, save, writeFile, removeFile, urlOf: getUrlOf, keep, markBad };
}

if (typeof module !== 'undefined') module.exports = { makePictureCacheStore };
