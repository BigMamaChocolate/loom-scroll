// caps: none
// Tapestry (art): downsized copies of vault pictures for Home. A phone photo decodes to tens of MB; a card never shows
// more than the screen's width, so each picture is read once, scaled so its long side is at most maxPx and kept as a
// blob url. Cached by path + mtime (a changed file is made again), one make in flight per key, failures cached as null,
// least recently used evicted past `cap` (its url revoked). gif and svg are never touched (load resolves null and the
// caller keeps the original url). A disk copy made ahead (bolts picture-cache) comes first: option `disk` { urlOf(path,
// mtime) } answers synchronously with the adapter url of the cached file; only a miss makes the copy in memory, and
// `keep(path, url)` is told of it so the plugin can write it to the disk cache. The canvas work is `make` (injectable,
// so Node tests need no canvas).
// Tested in Node: tapestry/test/art/picture-thumbs.test.js.
const MAX_PX_CAP = 1600;
const DEFAULT_CAP = 400;
const JPEG_QUALITY = 0.85;
const SKIPPED = new Set(['gif', 'svg']);

type MakeOptions = { path: string; maxPx: number };
type Make = (buffer: ArrayBuffer, options: MakeOptions) => Promise<string>;
type ThumbOptions = {
  read: (path: string) => Promise<ArrayBuffer | null>;
  mtimeOf: (path: string) => number;
  maxPx: number;
  cap?: number;
  make?: Make;
  disk?: { urlOf: (path: string, mtime: number) => string | undefined };
  keep?: (path: string, url: string) => void;
};
type Entry = { key: string; url: string | null };

/** The long-side limit for this screen: its width in device pixels, never over 1600. */
function getThumbMaxPx({ screenW, dpr }: { screenW: number; dpr: number }): number {
  return Math.min(MAX_PX_CAP, screenW * dpr);
}

const getExtension = (path: string): string => (path.split('.').pop() || '').toLowerCase();

/** Scale the picture in `buffer` to maxPx and return it as a blob (real canvas: Obsidian only). */
async function makeThumbBlob(buffer: ArrayBuffer, { path, maxPx }: MakeOptions): Promise<Blob> {
  const extension = getExtension(path),
    isPng = extension === 'png',
    type = isPng ? 'image/png' : 'image/jpeg',
    mime = isPng ? 'image/png' : extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : 'image/' + extension,
    full = await createImageBitmap(new Blob([buffer], { type: mime })),
    scale = Math.min(1, maxPx / Math.max(full.width, full.height)),
    width = Math.max(1, Math.round(full.width * scale)),
    height = Math.max(1, Math.round(full.height * scale)),
    canvas = new OffscreenCanvas(width, height),
    context = canvas.getContext('2d');
  if (!context) throw new Error('no canvas');
  context.drawImage(full, 0, 0, width, height);
  full.close();
  return canvas.convertToBlob(isPng ? { type } : { type, quality: JPEG_QUALITY });
}

/** The blobs behind the urls just made, until `keep` takes them for the disk (the newest few). */
const RECENT_BLOBS = new Map<string, Blob>();
const RECENT_CAP = 50;

/** The same, as a blob url. */
async function makeThumbUrl(buffer: ArrayBuffer, options: MakeOptions): Promise<string> {
  const blob = await makeThumbBlob(buffer, options),
    url = URL.createObjectURL(blob);
  RECENT_BLOBS.set(url, blob);
  if (RECENT_BLOBS.size > RECENT_CAP) RECENT_BLOBS.delete(RECENT_BLOBS.keys().next().value as string);
  return url;
}

/** The bytes behind a url makeThumbUrl just made (once; null for any other url). */
async function takeThumbBytes(url: string): Promise<ArrayBuffer | null> {
  const blob = RECENT_BLOBS.get(url);
  RECENT_BLOBS.delete(url);
  return blob ? blob.arrayBuffer() : null;
}

/** The same, as the bytes of the file (for the disk cache). */
async function makeThumbBytes(buffer: ArrayBuffer, options: MakeOptions): Promise<ArrayBuffer> {
  return (await makeThumbBlob(buffer, options)).arrayBuffer();
}

/** Let go of an entry's blob url. */
function toRevokeUrl(entry?: Entry): void {
  if (entry && entry.url) URL.revokeObjectURL(entry.url);
}

/** Tell `keep` of a copy just made (a disk copy that cannot be written is made again later). */
function tellKeep(keep: ThumbOptions['keep'], path: string, url: string): void {
  try {
    if (keep) keep(path, url);
  } catch {
    // (see above)
  }
}

/** Puts an entry last in the cache (the most recent). */
function touchEntry(done: Map<string, Entry>, path: string, entry: Entry): void {
  done.delete(path);
  done.set(path, entry);
}

/** Drops the oldest entries over the cap, and lets go of their blob urls. */
function trimEntries(done: Map<string, Entry>, cap: number): void {
  while (done.size > cap) {
    const [oldest, entry] = done.entries().next().value as [string, Entry];
    done.delete(oldest);
    toRevokeUrl(entry);
  }
}

/** The thumbs of one plugin: { urlOf(path) -> cached url | undefined, load(path) -> url | null, release() }. */
function makePictureThumbs({ read, mtimeOf, maxPx, cap = DEFAULT_CAP, make = makeThumbUrl, disk, keep }: ThumbOptions) {
  const done = new Map<string, Entry>(), // (path -> entry, oldest first: a Map keeps insertion order)
    inFlight = new Map<string, Promise<string | null>>();
  let generation = 0; // (release() moves it on: a make that started before it is stale)
  const getKey = (path: string): string => path + '@' + mtimeOf(path);
  const touch = (path: string, entry: Entry): void => touchEntry(done, path, entry);
  const trimCache = (): void => trimEntries(done, cap);
  const makeOne = async (path: string, key: string): Promise<string | null> => {
    const startedIn = generation;
    let url: string | null = null;
    try {
      const buffer = await read(path);
      if (buffer) url = await make(buffer, { path, maxPx });
    } catch {
      url = null; // (a picture that cannot be decoded keeps its original url)
    }
    if (startedIn !== generation) {
      // (released while it made: the result is dropped and its blob url let go)
      if (url) URL.revokeObjectURL(url);
      return null;
    }
    if (url) tellKeep(keep, path, url);
    toRevokeUrl(done.get(path));
    touch(path, { key, url });
    inFlight.delete(key);
    trimCache();
    return url;
  };

  const getDiskUrl = (path: string): string | undefined => (disk ? disk.urlOf(path, mtimeOf(path)) : undefined);

  function getUrl(path: string): string | undefined {
    const entry = done.get(path);
    if (getDiskUrl(path)) return getDiskUrl(path);
    if (!entry || entry.key !== getKey(path) || !entry.url) return undefined;
    touch(path, entry);
    return entry.url;
  }
  function load(path: string): Promise<string | null> {
    if (SKIPPED.has(getExtension(path))) return Promise.resolve(null);
    if (getDiskUrl(path)) return Promise.resolve(getDiskUrl(path) as string);
    const key = getKey(path),
      entry = done.get(path);
    if (entry && entry.key === key) {
      touch(path, entry);
      return Promise.resolve(entry.url);
    }
    const pending = inFlight.get(key);
    if (pending) return pending;
    const started = makeOne(path, key);
    inFlight.set(key, started);
    return started;
  }
  function release(): void {
    done.forEach(toRevokeUrl);
    done.clear();
    inFlight.clear();
    generation++;
  }

  return { urlOf: getUrl, load, release };
}

if (typeof module !== 'undefined')
  module.exports = { getThumbMaxPx, makePictureThumbs, makeThumbBytes, takeThumbBytes };
