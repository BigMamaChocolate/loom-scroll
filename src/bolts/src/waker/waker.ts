// caps: none
// Bolts (model): wakes jobs on events. Used by createLoom (core.js).
// makeLoomWaker(environment) -> { emit(event, payload), emitMany(events), flush() }, each returning a Promise.
//   environment needs: jobs, store, metas (Map path -> NoteMeta), refresh(), conv, bus, runner, staleIds, chat, log,
//   setTimer(callback, ms) -> handle, clearTimer(handle).
// emit: a note event marks the findings that cite that path as stale at once; every job that wakes on the event and
// reads that
// note (or already has a finding citing it) reruns after a 1 s quiet time (one rerun however many events). Model jobs
// only
// wake on day-started or asked (one with noteWake(path, conv) also wakes on a note event for a path it accepts, such
// as clip-summary for the clips folder), run one after the other, and chat.release() runs when the last one is done.
// emitMany([{ event, payload }]) is those events in order with one note list refresh for all of them (a burst of saves
// lists the vault once). An event with payload.job (asked) wakes just that job. flush() runs what is waiting now
// (tests, shutdown).

// TODO(contract: createLoom wiring in shuttle/shared/gateway/core): the environment keys are named by their callers
interface WakerEnvironment {
  jobs: Map<string, any>;
  store: any;
  metas: Map<string, any>;
  refresh: () => any;
  conv: any;
  bus: any;
  runner: any;
  staleIds: Set<string>;
  chat?: any;
  log: (text: string) => void;
  setTimer: (callback: () => unknown, milliseconds: number) => unknown;
  clearTimer: (handle: unknown) => void;
}

/** A model job that names noteWake(path, conv) also wakes on a note event for a path it accepts (the clips folder). */
const getWakesOnNote = (job: any, payload: any, conv: any): boolean =>
  typeof job.noteWake === 'function' && typeof payload.path === 'string' && !!job.noteWake(payload.path, conv);

/** Whether a job reads a note: the note is in the list and the job's own rule takes it. */
const getReadsMeta = (job: any, meta: any, conv: any): boolean => !!meta && job.reads(meta, conv);

function makeLoomWaker(environment: WakerEnvironment) {
  const DEBOUNCE_MS = 1000;
  const NOTE_EVENTS = ['note-changed', 'note-renamed', 'note-deleted'];
  const MODEL_EVENTS = ['day-started', 'asked'];
  const timersByJob = new Map<string, { handle: unknown; job: any }>();
  const getPathsOf = (payload) => [payload.path, payload.old].filter(Boolean);

  const getCitesPath = (job, path: string) => environment.store.byPath(path).some((finding) => finding.job === job.id);
  const getReadsPath = (job, path: string) => getReadsMeta(job, environment.metas.get(path), environment.conv);

  function markStale(paths: string[]) {
    const kinds = new Set<string>();
    for (const path of paths) {
      for (const finding of environment.store.byPath(path)) {
        environment.staleIds.add(finding.id);
        kinds.add(finding.kind);
      }
    }
    // the channels that read these kinds redraw (they keep their last cards while nothing they read has changed)
    if (kinds.size) environment.bus.emit('cards-changed', { kinds: Array.from(kinds) });
  }

  function getWakesOn(job, event: string, payload) {
    if (!job.wakes.includes(event)) return false;
    const isNoteWake = NOTE_EVENTS.includes(event) && getWakesOnNote(job, payload, environment.conv);
    if (job.by === 'model' && !MODEL_EVENTS.includes(event) && !isNoteWake) return false;
    if (payload.job) return payload.job === job.id;
    const paths = getPathsOf(payload);
    return !paths.length || paths.some((path) => getReadsPath(job, path) || getCitesPath(job, path));
  }

  const hasPendingModelJob = () =>
    Array.from(timersByJob.keys()).some((recordId) => environment.jobs.get(recordId).by === 'model');

  async function fireJob(job) {
    timersByJob.delete(job.id);
    try {
      await environment.runner.run(job.id);
    } catch (error) {
      environment.log(`job ${job.id} failed: ${error && error.message}`);
    }
    if (job.by === 'model' && !hasPendingModelJob() && environment.chat && environment.chat.release)
      await environment.chat.release();
  }

  function scheduleJob(job) {
    if (timersByJob.has(job.id)) environment.clearTimer(timersByJob.get(job.id).handle);
    const entry = { handle: environment.setTimer(() => fireJob(job), DEBOUNCE_MS), job };
    timersByJob.set(job.id, entry);
  }

  // The listing is the costly part of an event, so a burst takes it once, after every event is announced and before
  // any job is asked what it reads.
  async function emitMany(events: { event: string; payload?: any }[]) {
    const items = events.map((item) => ({ event: item.event, payload: item.payload || {} }));
    for (const item of items) environment.bus.emit(item.event, item.payload);
    if (items.some((item) => getPathsOf(item.payload).length)) await environment.refresh();
    for (const { event, payload } of items) {
      if (NOTE_EVENTS.includes(event)) markStale(getPathsOf(payload));
      for (const job of environment.jobs.values()) if (getWakesOn(job, event, payload)) scheduleJob(job);
    }
  }

  const emit = (event: string, payload: any = {}) => emitMany([{ event, payload }]);

  async function flush() {
    const due = Array.from(timersByJob.values());
    for (const entry of due) environment.clearTimer(entry.handle);
    for (const entry of due) await fireJob(entry.job);
  }

  return { emit, emitMany, flush };
}

if (typeof module !== 'undefined') module.exports = { makeLoomWaker };
