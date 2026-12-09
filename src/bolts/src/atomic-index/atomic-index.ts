// caps: none
// Bolts: the atomic notes index. Finds "the same idea" and "the nearest note" in a notes folder on any device.
// One index, two scales: VECTORS whenever an embedder answers (every note has a vector under the current embed model),
// WORDS always (note-pick-words, no model). Any embed that throws (no embeddings, AI Off, down, a phone) quietly means
// words: nothing is shown or rethrown. The chat model still judges same or new; the scale only chooses what it sees.
// Port of Index in dev/engine/zk.py (sync, search, sim, put, lookup), on the vault adapter instead of SQLite.
//
// createAtomicIndex({ adapter, notesFolder, dir, embed, model, batch? })
//   adapter: Obsidian's vault adapter (exists, read, write, readBinary, writeBinary, list, stat, mkdir)
//   notesFolder: vault folder of the notes (e.g. 'Zettels'); dir: the plugin folder to keep the cache in
//   embed(texts) -> [vector]: the chosen AI's embedder, or any function that throws; model: its name ('' = none)
// sync() -> { embedded, kept, removed, scale }: walks the folder, re-reads only notes whose mtime or size changed,
//   re-embeds only changed text (batches of 16), drops deleted notes
// search(query, k, { exclude }) -> [{ rel, score, scale }]; query = text, a vector, or { text, vector }
// sim(rel, vector) -> number | null; lookup(name) -> rel | null (titles and aliases; a title beats an alias)
// put(rel, fileText, vector?): add or replace a note just written; flush(): save; scale(); size(); shown(rel)
// Cache: `<dir>/notes.json` (model independent) and `<dir>/vectors.bin` (thrown away when the model differs).
// Tested in Node (test/atomic-index/atomic-index.test.js).
const { VectorCache, getVcUnit } = require('../vector-cache/vector-cache.ts');
const { makeNoteRecord } = require('./note-record.ts');
const { searchWords } = require('./word-scores.ts');
const { searchVectors, getSimilarity } = require('./vector-scores.ts');
const { readNoteList, writeNoteList, ensureFolder } = require('./index-files.ts');
const { readNotesFolder } = require('./folder-reader.ts');

const EMBED_BATCH = 16;
const DEFAULT_HITS = 8;

type Embed = (texts: string[]) => Promise<ArrayLike<number>[]>;
type Query = string | ArrayLike<number> | { text?: string; vector?: ArrayLike<number> };
type Scale = 'vector' | 'words';

const getVectorKey = (record: { rel: string; hash: string }): string => `${record.rel}#${record.hash}`;
const isVectorQuery = (query: Query): query is ArrayLike<number> => typeof query === 'object' && 'length' in query;

/** What a search was asked: the text and/or vector, whichever the caller had. */
function getQueryParts(query: Query): { text: string; vector: ArrayLike<number> | null } {
  if (typeof query === 'string') return { text: query, vector: null };
  if (isVectorQuery(query)) return { text: '', vector: query };
  return { text: query.text || '', vector: query.vector || null };
}

class AtomicIndex {
  adapter: any;
  notesFolder: string;
  dir: string;
  embed: Embed;
  model: string;
  batch: number;
  records = new Map<string, any>(); // rel -> note record
  names = new Map<string, string>(); // lower-case title or alias -> rel
  cache: any; // VectorCache: one unit vector per `rel#hash`
  isLoaded = false;
  isListDirty = false;

  constructor(options: {
    adapter: any;
    notesFolder: string;
    dir: string;
    embed: Embed;
    model: string;
    batch?: number;
  }) {
    this.adapter = options.adapter;
    this.notesFolder = options.notesFolder;
    this.dir = options.dir;
    this.embed = options.embed;
    this.model = options.model || '';
    this.batch = options.batch || EMBED_BATCH;
    this.cache = new VectorCache(options.adapter, options.dir);
  }

  /** Titles and aliases to notes, lower case. Aliases first so a real title always wins. */
  rebuildNames(): void {
    this.names = new Map();
    const records = [...this.records.values()];
    for (const record of records) {
      for (const alias of record.aliases) {
        if (!this.names.has(alias.toLowerCase())) this.names.set(alias.toLowerCase(), record.rel);
      }
    }
    for (const record of records) this.names.set(record.title.toLowerCase(), record.rel);
  }

  async load(): Promise<void> {
    if (this.isLoaded) return;
    this.isLoaded = true;
    const list: Record<string, any> = await readNoteList(this.adapter, this.dir);
    for (const [rel, record] of Object.entries(list)) {
      const isRecord = record && typeof record.hash === 'string' && Array.isArray(record.aliases);
      if (isRecord) this.records.set(rel, { ...record, rel });
    }
    if (this.model) await this.cache.load(this.model);
    this.rebuildNames();
  }

  hasVector(record: any): boolean {
    return this.cache.has(getVectorKey(record));
  }

  /** 'vector' when every note has a vector under the current model, else 'words'. */
  scale(): Scale {
    if (!this.model || !this.records.size) return 'words';
    for (const record of this.records.values()) if (!this.hasVector(record)) return 'words';
    return 'vector';
  }

  // embeds the notes that have no vector yet, in batches; the first failure of any kind stops it and leaves words
  async fillVectors(): Promise<number> {
    if (!this.model) return 0;
    const missing = [...this.records.values()].filter((record) => !this.hasVector(record));
    let embedded = 0;
    for (let start = 0; start < missing.length; start += this.batch) {
      const part = missing.slice(start, start + this.batch);
      try {
        const vectors = await this.embed(part.map((record) => record.text));
        if (!Array.isArray(vectors) || vectors.length !== part.length) return embedded;
        part.forEach((record, i) => this.cache.set(getVectorKey(record), getVcUnit(vectors[i])));
        embedded += part.length;
      } catch (error) {
        return embedded;
      }
    }
    return embedded;
  }

  async flush(): Promise<void> {
    if (this.isListDirty) {
      const list: Record<string, unknown> = {};
      for (const [rel, record] of this.records) list[rel] = record;
      await writeNoteList(this.adapter, this.dir, list);
      this.isListDirty = false;
    }
    if (!this.model) return;
    const keep = new Set([...this.records.values()].map(getVectorKey));
    const hasStale = [...this.cache.map.keys()].some((key: string) => !keep.has(key));
    if (this.cache.changed || hasStale) {
      await ensureFolder(this.adapter, this.dir);
      await this.cache.save(keep);
    }
  }

  async sync() {
    await this.load();
    const read = await readNotesFolder(this.adapter, this.notesFolder, this.records);
    const removed = [...this.records.keys()].filter((rel) => !read.records.has(rel)).length;
    if (removed || read.isChanged) this.isListDirty = true;
    this.records = read.records;
    this.rebuildNames();
    const embedded = await this.fillVectors();
    await this.flush();
    return { embedded, kept: this.records.size - embedded, removed, scale: this.scale() };
  }

  // the unit vector for a text, or null when no embedder answers
  async embedOne(text: string): Promise<Float32Array | null> {
    if (!this.model) return null;
    try {
      const vectors = await this.embed([text]);
      return Array.isArray(vectors) && vectors.length === 1 ? getVcUnit(vectors[0]) : null;
    } catch (error) {
      return null;
    }
  }

  getVectorEntries(): Array<{ rel: string; vector: Float32Array }> {
    return [...this.records.values()].map((record) => ({
      rel: record.rel,
      vector: this.cache.get(getVectorKey(record))
    }));
  }

  async search(query: Query, k?: number, options?: { exclude?: string[] }) {
    await this.load();
    const limit = k || DEFAULT_HITS;
    const exclude = (options && options.exclude) || [];
    const parts = getQueryParts(query);
    if (this.scale() === 'vector') {
      const vector = parts.vector || (parts.text ? await this.embedOne(parts.text) : null);
      if (vector) return searchVectors(vector, this.getVectorEntries(), { k: limit, exclude });
    }
    return parts.text ? searchWords(parts.text, [...this.records.values()], { k: limit, exclude }) : [];
  }

  getNoteSim(rel: string, vector: ArrayLike<number>): number | null {
    const record = this.records.get(rel);
    const stored = record && this.cache.get(getVectorKey(record));
    return stored ? getSimilarity(stored, vector) : null;
  }

  async getStat(rel: string, fileText: string): Promise<{ mtime: number; size: number }> {
    try {
      const stat = await this.adapter.stat(rel);
      if (stat) return stat;
    } catch (error) {
      // fall through: a note just written is still worth keeping
    }
    return { mtime: Date.now(), size: fileText.length };
  }

  async put(rel: string, fileText: string, vector?: ArrayLike<number>): Promise<void> {
    await this.load();
    const record = makeNoteRecord(rel, fileText, await this.getStat(rel, fileText));
    this.records.set(rel, record);
    this.rebuildNames();
    this.isListDirty = true;
    const own = vector ? getVcUnit(vector) : await this.embedOne(record.text);
    if (own) this.cache.set(getVectorKey(record), own);
  }

  lookup(name: string): string | null {
    return this.names.get(String(name).trim().toLowerCase()) || null;
  }

  getShownText(rel: string): string | null {
    const record = this.records.get(rel);
    return record ? record.text : null;
  }

  size(): number {
    return this.records.size;
  }
}

function createAtomicIndex(options: {
  adapter: any;
  notesFolder: string;
  dir: string;
  embed: Embed;
  model: string;
  batch?: number;
}) {
  const index = new AtomicIndex(options);
  // plain functions, so a caller may pass them around without losing `this`
  return {
    sync: () => index.sync(),
    search: (query: Query, k?: number, searchOptions?: { exclude?: string[] }) => index.search(query, k, searchOptions),
    sim: (rel: string, vector: ArrayLike<number>) => index.getNoteSim(rel, vector),
    put: (rel: string, fileText: string, vector?: ArrayLike<number>) => index.put(rel, fileText, vector),
    flush: () => index.flush(),
    lookup: (name: string) => index.lookup(name),
    shown: (rel: string) => index.getShownText(rel),
    scale: () => index.scale(),
    size: () => index.size()
  };
}

if (typeof module !== 'undefined') module.exports = { createAtomicIndex };
