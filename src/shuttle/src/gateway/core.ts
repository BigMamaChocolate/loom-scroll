// caps: none
// Shuttle (gateway) core: reads notes through `io`, runs jobs, keeps findings, and answers the view-model.
// createLoom(needs) -> { ready, emit, emitMany, flush, refresh, on, runJob, outcomeOf, findings, present, command,
// undoLast }
//   outcomeOf(jobId): how the job's last run ended, { isOk, at, error? }, or undefined (the runner keeps it).
//   needs = io (list() -> [NoteMeta], read(path) -> text, write(path, text)), store, decisions, undo, now() -> ms,
//   words, conv, jobs ([Job]), mappers ([Mapper]); optional: chat, log(text), save(), setTimer(fn, ms),
//   clearTimer(handle).
// Shapes and rules: dev/docs/loom-contracts.md. A job or mapper that fails loomCheck throws here, naming the problems.
// The work is split over makeLoomRunner, makeLoomWaker, makeLoomPresenter and makeLoomCommander (one file each);
// this file
// only wires them to one shared `env`. emit is async (it refreshes the note list first); `ready` resolves once the
// store is loaded.
// kit requires (dev/tools/to-modules.js)
const { loomCheck } = require('../../../bolts/src/contracts/contracts.ts');
const { createLoomBus } = require('../../../bolts/src/bus/bus.ts');
const { makeLoomRunner } = require('../../../bolts/src/runner/runner.ts');
const { makeLoomWaker } = require('../../../bolts/src/waker/waker.ts');
const { makeLoomPresenter } = require('./presenter.ts');
const { makeLoomCommander } = require('./commander.ts');

/**
 * @typedef {{ path: string, mtime: number }} NoteMeta
 * @typedef {{ list(): Promise<NoteMeta[]> | NoteMeta[], read(path: string): Promise<string> | string, write(path:
 * string, text: string): Promise<unknown> | unknown }} LoomIo
 * @typedef {{
 * io: LoomIo, store: ReturnType<typeof import('../../../bolts/src/store/store.js').createFindingStore>, decisions:
 * ReturnType<typeof import('../../../bolts/src/decisions/decisions.js').createDecisions>, undo: any, now(): number,
 * chat?: any, folders?(): any, hub?: { cards(): any[] }, drafts?: { last(): any }, pictures?: any, words: any,
 * conv: any, jobs: { id: string }[], mappers: any[],
 * log?(text: string): void, save?(): unknown, setTimer?(fn: () => void, ms: number): ReturnType<typeof setTimeout>,
 * clearTimer?(handle: ReturnType<typeof setTimeout>): void
 * }} LoomNeeds
 */
/**
 * The note list refresher: callers in the same tick (an event burst) share one io.list(); a caller after it started
 * gets its own, so a later change is never missed. It leaves the fresh list in env.metas.
 * @param {LoomIo} noteIo
 * @param {(list: NoteMeta[]) => void} keepList
 */
function makeNoteLister(noteIo, keepList) {
  /** @type {Promise<any[]> | null} */
  let listing = null;
  return () => {
    if (!listing) {
      listing = Promise.resolve().then(async () => {
        listing = null;
        const list = await noteIo.list();
        keepList(list);
        return list;
      });
    }
    return listing;
  };
}

/** A finished job tells the channels which kinds changed (the kinds it holds now and the ones it held before). */
function tellChannelsOfJobs(store, bus) {
  const heldKinds = new Map();
  if (!store.onPut) return;
  store.onPut((jobId) => {
    const found = new Set((store.get(jobId) || { findings: [] }).findings.map((finding) => finding.kind));
    const kinds = new Set([...(heldKinds.get(jobId) || []), ...found]);
    heldKinds.set(jobId, found);
    bus.emit('cards-changed', { kinds: Array.from(kinds) });
  });
}

function getStoredFindingsOf(store, filter: { job?: unknown; kind?: unknown }, allJobIds: string[]) {
  if (filter.kind) return store.byKind([filter.kind]);
  const jobIds = filter.job ? [filter.job] : allJobIds;
  return [].concat(...jobIds.map((jobId) => (store.get(jobId) || { findings: [] }).findings));
}

/**
 * @param {LoomNeeds} needs
 */
function createLoom(needs) {
  const rejects = [].concat(
    needs.jobs.map((job) => loomCheck.job(job)),
    needs.mappers.map((mapper) => loomCheck.mapper(mapper))
  );
  const broken = rejects.filter((problems) => problems.length);
  if (broken.length)
    throw new Error('Loom refused a job or mapper: ' + broken.map((problems) => problems.join('; ')).join(' | '));

  const bus = createLoomBus({
    onError: (/** @type {any} */ error, event) =>
      (needs.log || (() => undefined))(`listener for ${event} failed: ${error && error.message}`)
  });
  // env is the one object the four sub-modules share; they add refresh, runner and emit to it, so its shape stays open
  /** @type {any} */
  const env = Object.assign({}, needs, {
    jobs: new Map(needs.jobs.map((job) => [job.id, job])),
    metas: new Map(),
    staleIds: new Set(),
    bus,
    log: needs.log || (() => undefined),
    setTimer: needs.setTimer || ((callback, millis) => setTimeout(callback, millis)),
    clearTimer: needs.clearTimer || ((handle) => clearTimeout(handle))
  });
  env.refresh = makeNoteLister(needs.io, (list) => {
    env.metas = new Map(list.map((note) => [note.path, note]));
  });
  tellChannelsOfJobs(needs.store, bus);
  env.runner = makeLoomRunner(env);
  const waker = makeLoomWaker(env);
  env.emit = waker.emit;
  env.emitMany = waker.emitMany;
  const presenter = makeLoomPresenter(env);
  const commander = makeLoomCommander(env);
  const ready = needs.store
    .load()
    .then(env.refresh)
    .then(() => undefined);
  const getStoredFindings = (filter: { job?: unknown; kind?: unknown }) =>
    getStoredFindingsOf(needs.store, filter, Array.from(env.jobs.keys()));
  const getFindings = (filter: { job?: unknown; kind?: unknown } = {}) =>
    getStoredFindings(filter).filter(
      (finding) =>
        (!filter.job || finding.job === filter.job) &&
        (!filter.kind || finding.kind === filter.kind) &&
        presenter.visible(finding)
    );

  return {
    ready,
    emit: waker.emit,
    emitMany: waker.emitMany,
    flush: waker.flush,
    refresh: env.refresh,
    on: bus.on,
    runJob: env.runner.run,
    outcomeOf: env.runner.outcomeOf,
    findings: getFindings,
    present: presenter.present,
    command: commander.command,
    undoLast: commander.undoLast
  };
}

if (typeof module !== 'undefined') module.exports = { createLoom };
