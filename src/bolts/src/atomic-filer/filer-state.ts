// caps: none
// Bolts (thin wrapper over the vault adapter): the filer's progress, one record per file content (its hash), kept in
// the plugin folder as `<dir>/filer-state.json` and saved after every idea, so a closed Obsidian resumes where it
// stopped. Port of the engine's `recordings` table. A record: { name, status, text, sourceNote, candidates, done,
// results, topics }. A missing or damaged file reads as empty: it costs a re-split, never a note (an identical title
// merges).
// createFilerState(adapter, dir) -> { load(), get(hash) -> record | null, set(hash, fields), save() }
//   set merges fields into the record; save writes only when something changed
//   a done record keeps only its small done fact (status stays 'done', so the file is never filed twice); its results,
//   text, candidates and topics are dropped, on set and on load of an older saved file
// Tested in Node (test/atomic-filer/filer-state.test.js).
const { ensureFolder } = require('../atomic-index/index-files.ts');

const STATE_FILE = 'filer-state.json';

type StateRecord = Record<string, any>;

// Fields only needed while a file is being filed; once done they are dead weight in a file saved after every idea.
const WORKING_FIELDS = ['results', 'text', 'candidates', 'topics'];

function shrinkIfDone(record: StateRecord): StateRecord {
  if (record.status !== 'done') return record;
  const lean = { ...record };
  for (const field of WORKING_FIELDS) delete lean[field];
  return lean;
}

function createFilerState(adapter: any, dir: string) {
  const path = `${dir}/${STATE_FILE}`;
  let records: Record<string, StateRecord> = {};
  let isDirty = false;
  return {
    async load(): Promise<void> {
      try {
        if (!(await adapter.exists(path))) return;
        const parsed = JSON.parse(await adapter.read(path));
        records = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        for (const hash of Object.keys(records)) records[hash] = shrinkIfDone(records[hash] || {});
      } catch (error) {
        records = {};
      }
    },
    get(hash: string): StateRecord | null {
      return records[hash] ? { ...records[hash] } : null;
    },
    set(hash: string, fields: StateRecord): void {
      records[hash] = shrinkIfDone({ ...(records[hash] || {}), ...fields });
      isDirty = true;
    },
    async save(): Promise<void> {
      if (!isDirty) return;
      await ensureFolder(adapter, dir);
      await adapter.write(path, JSON.stringify(records));
      isDirty = false;
    }
  };
}

if (typeof module !== 'undefined') module.exports = { createFilerState };
