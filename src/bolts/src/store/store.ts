// caps: notes-read, notes-write
// Bolts (model): the findings store. One file per job at <directory>/<job>.json (contract D2); deleting it is always
// safe.
// createFindingStore(adapter, directory) -> { load(), get(jobId), put(jobId, file), byKind(kinds), byPath(path),
// byId(id), onPut(listener(jobId)), isStale(finding, noteOf), skipped }
//   byKind / byPath / byId read maps kept beside the files (rebuilt on the first read after a put or load); the old
//   all() is gone, so nothing scans every finding.
//   put writes the file as compact JSON, and writes nothing when the findings are the ones the file already holds (the
//   file as last written or read). The run time (`ran`) and each finding's `made` move on every run, so they do not
//   count as a change: the store keeps the newer ones in memory, the file keeps the ones from when the findings last
//   changed. The listeners are told of every put, written or not.
//   adapter = Obsidian's vault adapter shape: { exists(path), read(path), write(path, text), list(dir) -> { files },
//   mkdir(dir) }
//   directory = `${manifest.dir}/findings` (never a literal; deploy copies only main.js, styles.css and manifest.json)
//   file = { v: 1, job, version, ran, findings: [] }; a file that does not parse or has no findings list is left out
//   and
//               its name is added to `skipped`, so the job simply reruns.
// isStale(finding, noteOf): noteOf(path) -> { mtime, hash? } | null. A finding is stale when a source note is gone, has
// another
// mtime than when the finding was made, or (when noteOf gives a hash) has another hash. A note whose hash is the
// one the finding holds is fresh even if its mtime moved (it was touched, not changed). Stale findings are hidden
// until the job reruns.

interface VaultAdapter {
  exists: Function;
  read: Function;
  write: Function;
  list: Function;
  mkdir?: Function;
}

interface FindingSource {
  path: string;
  mtime?: number;
  hash?: string;
}

interface Finding {
  kind?: string;
  id?: string;
  sources?: FindingSource[];
}

/**
 * The findings of the given job files by kind, by source path and by id. Order is file order, then finding order, as
 * the old all() gave; a finding that cites a path twice is listed once under it.
 */
function makeFindingIndex(files: Iterable<any>) {
  const kinds = new Map<string, any[]>();
  const paths = new Map<string, any[]>();
  const ids = new Map<string, any>();
  const places = new Map<any, number>();
  const addTo = (table: Map<string, any[]>, key: string, finding: Finding) => {
    if (!table.has(key)) table.set(key, []);
    table.get(key).push(finding);
  };
  for (const file of files) {
    for (const finding of file.findings) {
      places.set(finding, places.size);
      addTo(kinds, finding.kind, finding);
      ids.set(finding.id, finding);
      const cited = new Set<string>((finding.sources || []).map((source: FindingSource) => source.path));
      for (const path of cited) addTo(paths, path, finding);
    }
  }
  // Several kinds are merged back into file order by each finding's place.
  const getByKind = (wanted: string[]) => {
    const lists = Array.from(new Set(wanted), (kind) => kinds.get(kind) || []);
    if (lists.length === 1) return lists[0].slice();
    return [].concat(...lists).sort((first, second) => places.get(first) - places.get(second));
  };
  return {
    byKind: getByKind,
    byPath: (path: string) => (paths.get(path) || []).slice(),
    byId: (findingId: string) => ids.get(findingId) || null
  };
}

function getFindingIsStale(finding: Finding, noteOf: (path: string) => { mtime: number; hash?: string } | null) {
  return finding.sources.some((source: FindingSource) => {
    const note = noteOf(source.path);
    if (!note) return true;
    if (note.hash !== undefined && note.hash === source.hash) return false; // same text read: touched, not changed
    if (note.mtime !== source.mtime) return true;
    return note.hash !== undefined && note.hash !== source.hash;
  });
}

/**
 * What a job's file says apart from when the run was: the file as text without its `ran` and without each finding's
 * `made` (a finding's own `data.made` stays). Two files with the same text here hold the same findings.
 */
function getContentOf(file: { findings: any[] }): string {
  const findings = file.findings.map((finding) => ({ ...finding, made: 0 }));
  return JSON.stringify({ ...file, ran: 0, findings });
}

const getPathOfJob = (directory: string, jobId: string) => `${directory}/${jobId}.json`;

/** Writes a job's file as compact JSON, making the findings folder first when it is not there. */
async function writeFindingFile(adapter: VaultAdapter, directory: string, stored: { job: string }) {
  if (adapter.mkdir && !(await adapter.exists(directory))) await adapter.mkdir(directory);
  await adapter.write(getPathOfJob(directory, stored.job), JSON.stringify(stored));
}

function createFindingStore(adapter: VaultAdapter, directory: string) {
  const filesByJob = new Map<string, any>();
  const contentByJob = new Map<string, string>(); // (getContentOf the file as last written or read, per job)
  const skipped: string[] = [];
  const putListeners = new Set<(jobId: string) => void>();

  async function readFindingFile(path: string) {
    try {
      const file = JSON.parse(await adapter.read(path));
      return file && Array.isArray(file.findings) ? file : null;
    } catch (error) {
      skipped.push(path);
      return null;
    }
  }

  async function load() {
    filesByJob.clear();
    contentByJob.clear();
    index = null;
    skipped.length = 0;
    if (!(await adapter.exists(directory))) return;
    const listing = await adapter.list(directory);
    for (const path of listing.files.filter((name: string) => name.endsWith('.json'))) {
      const file = await readFindingFile(path);
      if (file && file.job) {
        filesByJob.set(file.job, file);
        contentByJob.set(file.job, getContentOf(file));
      } else if (!skipped.includes(path)) skipped.push(path);
    }
    index = null; // (a read while the files were coming in built the maps from fewer of them)
  }

  async function put(jobId: string, file: { findings: any[] }) {
    const stored = Object.assign({ v: 1, job: jobId }, file, { job: jobId });
    const content = getContentOf(stored);
    if (content !== contentByJob.get(jobId)) {
      await writeFindingFile(adapter, directory, stored);
      contentByJob.set(jobId, content); // (only once the write went through)
    }
    filesByJob.set(jobId, stored);
    index = null;
    for (const listener of Array.from(putListeners)) listener(jobId);
    return stored;
  }

  const get = (jobId: string) => filesByJob.get(jobId) || null;

  // The maps are kept beside the files: a put or load drops them, the next read builds them in one pass.
  let index: ReturnType<typeof makeFindingIndex> | null = null;
  const getIndex = () => (index = index || makeFindingIndex(filesByJob.values()));

  return {
    load,
    get,
    put,
    byKind: (kinds: string[]) => getIndex().byKind(kinds),
    byPath: (path: string) => getIndex().byPath(path),
    byId: (findingId: string) => getIndex().byId(findingId),
    onPut: (listener: (jobId: string) => void): void => {
      putListeners.add(listener);
    },
    isStale: getFindingIsStale,
    skipped
  };
}

if (typeof module !== 'undefined') module.exports = { createFindingStore };
