// caps: none
// A persistent embedding cache: one vector per KEY (e.g. a canon line's hash), kept between sessions in ONE binary file
// (header with the keys, then the numbers), written in one go so the two can never disagree. Taken from Worldkeeper.
// new VectorCache(files, dir): files = { exists, readBinary, writeBinary } (vault adapter); the file is
// <dir>/vectors.bin.
// load(model): a cache made with another embedding model is thrown away, never mixed. set / get / has; save(keep) drops
// keys not in the keep Set and writes (one write at a time). Different from index.ts, which searches a list of
// documents.
const VECTOR_MAGIC = 0x31564b57; // "WKV1"

/** The vault adapter's file calls the cache needs. */
interface VectorFiles {
  exists(path: string): Promise<boolean>;
  readBinary(path: string): Promise<ArrayBuffer>;
  writeBinary(path: string, data: ArrayBuffer): Promise<void>;
}

class VectorCache {
  files: VectorFiles;
  path: string;
  model: string | null;
  map: Map<string, Float32Array>;
  changed: boolean;
  writing: Promise<unknown>;

  constructor(files: VectorFiles, dir: string) {
    this.files = files;
    this.path = `${dir}/vectors.bin`;
    this.model = null;
    this.map = new Map();
    this.changed = false;
    this.writing = Promise.resolve();
  }

  // One file: a short header that names the lines, then their numbers. Written in one go, so the two can never
  // disagree, which they could if a write was interrupted between two files.
  async load(model: string): Promise<void> {
    if (this.model === model) return;
    this.model = model;
    this.map = new Map();
    this.changed = false;
    try {
      if (!(await this.files.exists(this.path))) return;
      const buffer = await this.files.readBinary(this.path);
      const header = new DataView(buffer, 0, 8);
      if (header.getUint32(0, true) !== VECTOR_MAGIC) return;
      const metaSize = header.getUint32(4, true);
      const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, metaSize)));
      // made with another embedding model
      if (!meta || meta.model !== model || !Array.isArray(meta.keys) || !(meta.dim > 0)) return;
      const numbersStart = 8 + metaSize + ((4 - (metaSize % 4)) % 4);
      if (buffer.byteLength !== numbersStart + meta.keys.length * meta.dim * 4) return; // cut short
      const allNumbers = new Float32Array(buffer, numbersStart, meta.keys.length * meta.dim);
      meta.keys.forEach((key: string, i: number) =>
        this.map.set(key, allNumbers.subarray(i * meta.dim, (i + 1) * meta.dim))
      );
    } catch (error) {
      this.map = new Map(); // unreadable: it is only a cache, so start again
    }
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  get(key: string): Float32Array | undefined {
    return this.map.get(key);
  }

  set(key: string, vector: Float32Array): void {
    const anyVector = this.map.values().next().value;
    // the model now gives vectors of another size
    if (anyVector && anyVector.length !== vector.length) this.map = new Map();
    this.map.set(key, vector);
    this.changed = true;
  }

  // One write at a time, each of the cache as it is at that moment.
  save(keep?: Set<string>): Promise<void> {
    const run = this.writing.then(() => this.write(keep));
    this.writing = run.catch(() => {});
    return run;
  }

  async write(keep?: Set<string>): Promise<void> {
    if (keep)
      for (const key of [...this.map.keys()]) {
        if (!keep.has(key)) {
          this.map.delete(key);
          this.changed = true;
        }
      }
    if (!this.changed) return;
    const keys = [...this.map.keys()];
    const dim = keys.length ? this.map.get(keys[0])!.length : 0;
    const meta = new TextEncoder().encode(JSON.stringify({ model: this.model, dim, keys }));
    const numbersStart = 8 + meta.length + ((4 - (meta.length % 4)) % 4);
    const buffer = new ArrayBuffer(numbersStart + keys.length * dim * 4);
    const header = new DataView(buffer, 0, 8);
    header.setUint32(0, VECTOR_MAGIC, true);
    header.setUint32(4, meta.length, true);
    new Uint8Array(buffer, 8, meta.length).set(meta);
    const allNumbers = new Float32Array(buffer, numbersStart, keys.length * dim);
    keys.forEach((key, i) => allNumbers.set(this.map.get(key)!, i * dim));
    this.changed = false;
    try {
      await this.files.writeBinary(this.path, buffer);
    } catch (error) {
      this.changed = true;
      throw error;
    }
  }
}

function vcDot(list: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < list.length; i++) sum += list[i] * b[i];
  return sum;
}

function getVcUnit(values: ArrayLike<number>): Float32Array {
  const vector = Float32Array.from(values as ArrayLike<number>);
  let sumOfSquares = 0;
  for (let i = 0; i < vector.length; i++) sumOfSquares += vector[i] * vector[i];
  const length = Math.sqrt(sumOfSquares) || 1;
  for (let i = 0; i < vector.length; i++) vector[i] /= length;
  return vector;
}

if (typeof module !== 'undefined') module.exports = { VectorCache, VECTOR_MAGIC, vcDot, getVcUnit };
