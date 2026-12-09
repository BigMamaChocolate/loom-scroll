// caps: none
// Bolts (model): runs one job at a time and stores what it found. Used by createLoom (core.js).
// makeLoomRunner(environment) -> { run(jobId) -> Promise<[Finding]>, outcomeOf(jobId) -> JobOutcome | undefined }.
//   environment needs: jobs (Map id -> job), io, store, metas (Map path -> NoteMeta, kept fresh by start and
//   events), conv, words, chat, now(), log(text),
//   staleIds (Set); optional hub ({ cards() }) and drafts ({ last() }) are handed to jobs in the job context.
// A run lists the notes the job reads, calls job.run(jobContext), drops (and logs) findings that fail
// loomCheck.finding, keeps the
// first `cap`, and puts them in the store. Runs go through one queue, so two jobs never write at the same moment.
// outcomeOf(jobId): how the job's last run in this session ended, { isOk, at, error? }: not ok when the job threw, or
// when it carried on after the model could not be asked (the first model error is kept; a job lets its model helper
// catch that error, so the run itself still resolves). undefined = not run yet. Kept in memory, not saved.
// A job with the optional `runNote(note, ctx)` (contract) is run note by note: the runner keeps its findings per note
// path under a key of the note's mtime, ctime, hash, basename, tags and front matter, calls runNote only for a note
// whose key changed or is new, drops the entries of notes that left the list, and joins the findings in the order of
// the note list (made restamped to this run's time). The memo starts over when the day or the conv object changes.
// Other jobs run as before.
// The cap is `job.cap`, or more when the job sets capPerNote: the most findings per note it reads, so a vault that
// outgrows the cap loses none (cap stays the floor).
// kit requires (dev/tools/to-modules.js)
import type { Job, NoteMeta } from '../contracts/contracts-types.ts';

const { loomCheck } = require('../contracts/contracts.ts');

// TODO(contract: createLoom wiring in shuttle/shared/gateway/core): the environment keys (conv, words, chat, ...) are
// named by their callers
interface RunnerEnvironment {
  jobs: Map<string, any>;
  io: any;
  store: any;
  metas: Map<string, any>;
  conv: any;
  words: any;
  chat: any;
  now: () => number;
  log: (text: string) => void;
  staleIds: Set<string>;
  hub?: any;
  drafts?: any;
  undo?: any;
  pictures?: any;
}

/** How a job's last run ended: when, and (not ok) the error that ended it. */
interface JobOutcome {
  isOk: boolean;
  at: number;
  error?: unknown;
}

/** The outcome of a run that returned: ok, or (the model could not be asked) not ok with the first model error. */
const getOutcomeOf = (endedAt: number, modelError: unknown): JobOutcome =>
  modelError === undefined ? { isOk: true, at: endedAt } : { isOk: false, at: endedAt, error: modelError };

/** The chat a job is handed, telling `noteTrouble` each time asking the model throws (the job may carry on without). */
function watchChat(chat: any, noteTrouble: (error: unknown) => void) {
  if (!chat || typeof chat.json !== 'function') return chat;
  const watched = Object.create(chat);
  watched.json = async (request: unknown) => {
    try {
      return await chat.json(request);
    } catch (error) {
      noteTrouble(error);
      throw error;
    }
  };
  return watched;
}

/** The most findings a run keeps: the job's `cap`, raised to `capPerNote` for each note the job reads. */
const getCapOf = (job: { cap: number; capPerNote?: number }, noteCount: number): number =>
  Math.max(job.cap, (job.capPerNote || 0) * noteCount);

/**
 * What a note's findings depend on: every NoteMeta field the per-note jobs read (path is the memo's own key). The text
 * is covered by hash (when the list has one) and mtime. null when the key cannot be made: that note is always redone.
 */
function getNoteKey(note: NoteMeta & { hash?: string; tags?: string[] }): string | null {
  try {
    const tags = [...(note.tags || [])].sort();
    return JSON.stringify([note.mtime, note.ctime, note.hash, note.basename, tags, note.fm]);
  } catch {
    return null;
  }
}

type NoteMemo = { conv: unknown; day: string; entries: Map<string, { key: string | null; found: any[] }> };

/** The memo of per-note jobs: findingsOf(job, notes, ctx) = remembered findings joined with runNote's, or run's. */
function makeNoteMemos(getConv: () => unknown) {
  const memos = new Map<string, NoteMemo>();
  return {
    async findingsOf(job: Job, notes: any[], jobContext: any): Promise<any[]> {
      if (!job.runNote) return job.run(jobContext);
      const day = new Date(jobContext.now).toDateString();
      const old = memos.get(job.id);
      const isKept = !!old && old.conv === getConv() && old.day === day;
      const entries = new Map<string, { key: string | null; found: any[] }>();
      const found: any[] = [];
      for (const note of notes) {
        const key = getNoteKey(note);
        const memo = isKept ? old.entries.get(note.path) : undefined;
        if (memo && key !== null && memo.key === key) {
          entries.set(note.path, memo);
          for (const finding of memo.found) found.push({ ...finding, made: jobContext.now });
        } else {
          const made = await job.runNote(note, jobContext);
          entries.set(note.path, { key, found: made });
          found.push(...made);
        }
      }
      memos.set(job.id, { conv: getConv(), day, entries });
      return found;
    }
  };
}

/** A reader that asks the io once per path in a run. */
function makeRunReader(files: any) {
  const textsByPath = new Map();
  return async (path: string) => {
    if (!textsByPath.has(path)) textsByPath.set(path, await files.read(path));
    return textsByPath.get(path);
  };
}

function makeLoomRunner(environment: RunnerEnvironment) {
  let queue: Promise<unknown> = Promise.resolve();
  const outcomes = new Map<string, JobOutcome>();
  const noteMemos = makeNoteMemos(() => environment.conv);

  function keepValid(job, found: any[]) {
    return found.filter((finding) => {
      const problems = loomCheck.finding(finding);
      if (problems.length) environment.log(`job ${job.id} dropped a finding: ${problems.join('; ')}`);
      return !problems.length;
    });
  }

  async function runNow(job) {
    // the note list is the one the last event (or start) took; a job run never lists the vault again
    const notes = Array.from<any>(environment.metas.values()).filter((note) => job.reads(note, environment.conv));
    const prior = environment.store.get(job.id);
    let modelError: unknown;
    const jobContext = {
      notes,
      read: makeRunReader(environment.io),
      now: environment.now(),
      conv: environment.conv,
      words: environment.words,
      chat: watchChat(environment.chat, (error) => {
        if (modelError === undefined) modelError = error;
      }),
      prior,
      say: environment.log,
      signal: { stopped: false },
      hub: environment.hub,
      drafts: environment.drafts,
      io: environment.io,
      undo: environment.undo,
      pictures: environment.pictures
    };
    const found = await noteMemos.findingsOf(job, notes, jobContext);
    const kept = keepValid(job, found).slice(0, getCapOf(job, notes.length));
    for (const oldFinding of (prior && prior.findings) || []) environment.staleIds.delete(oldFinding.id);
    await environment.store.put(job.id, { version: job.version, ran: environment.now(), findings: kept });
    outcomes.set(job.id, getOutcomeOf(environment.now(), modelError));
    return kept;
  }

  function run(jobId: string) {
    const job = environment.jobs.get(jobId);
    if (!job) return Promise.reject(new Error('unknown job: ' + jobId));
    const next = queue.then(() =>
      runNow(job).catch((error) => {
        outcomes.set(jobId, { isOk: false, at: environment.now(), error });
        throw error;
      })
    );
    queue = next.then(
      () => undefined,
      (error) => environment.log(`job ${jobId} failed: ${error && error.message}`)
    );
    return next;
  }

  return { run, outcomeOf: (jobId: string): JobOutcome | undefined => outcomes.get(jobId) };
}

if (typeof module !== 'undefined') module.exports = { makeLoomRunner };
