// caps: none
// Shuttle: the port the picture-cache job works through (bolts/src/picture-cache): which pictures the cards carry and
// the reads, the small copy's making and the writes, all handed in so no Obsidian call lives here.
// makePicturePort({ findings(), resolveImage(link, notePath), mtimeOf(path), readBinary(path), makeBytes(buffer,
// options), store, maxPx }) -> { maxPx, list(), loadIndex(), saveIndex(index), read(path), make(buffer, options),
// writeFile(name, bytes), removeFile(name) }
//   findings() = the stored findings the cards are made from. The pictures: a forgotten finding's `pic` link (its note
//   path is data.path) and the `images` links of a shot finding (its note is its first source); each is resolved to
//   the vault path, once, with its mtime; a link whose image is not in the vault lends none.
// Tested in Node: shuttle/test/home/home-picture-port.test.js.
type Port = {
  findings: () => any[];
  resolveImage: (link: string, from: string) => string | null;
  mtimeOf: (path: string) => number;
  readBinary: (path: string) => Promise<ArrayBuffer | null>;
  makeBytes: (buffer: ArrayBuffer, options: { path: string; maxPx: number }) => Promise<ArrayBuffer>;
  store: any;
  maxPx: number;
};

/** The [link, note path] pairs the findings carry. */
function getLinksOf(findings: any[]): Array<[string, string]> {
  const links: Array<[string, string]> = [];
  for (const found of findings) {
    const fields = found.data || {};
    if (found.kind === 'forgotten' && fields.pic) links.push([fields.pic, fields.path]);
    const from = found.sources && found.sources[0] && found.sources[0].path;
    if (found.kind === 'shot' && Array.isArray(fields.images) && from)
      for (const image of fields.images) links.push([image, from]);
  }
  return links;
}

function makePicturePort(deps: Port) {
  const { store } = deps;
  return {
    maxPx: deps.maxPx,
    async list(): Promise<Array<{ path: string; mtime: number }>> {
      const seen = new Set<string>();
      const sources: Array<{ path: string; mtime: number }> = [];
      for (const [link, from] of getLinksOf(deps.findings())) {
        const path = deps.resolveImage(link, from);
        if (!path || seen.has(path)) continue;
        seen.add(path);
        sources.push({ path, mtime: deps.mtimeOf(path) });
      }
      return sources;
    },
    loadIndex: () => store.load(),
    saveIndex: (index: unknown) => store.save(index),
    read: (path: string) => deps.readBinary(path),
    make: (buffer: ArrayBuffer, options: { path: string; maxPx: number }) => deps.makeBytes(buffer, options),
    writeFile: (name: string, bytes: ArrayBuffer) => store.writeFile(name, bytes),
    removeFile: (name: string) => store.removeFile(name)
  };
}

if (typeof module !== 'undefined') module.exports = { makePicturePort };
