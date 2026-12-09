// caps: none
// Family rule: every write is logged and can be undone. Taken from Tucker's pouch.js.
// createUndoLog({ state, keep, now }): state = { get() -> object, save() -> Promise } (the plugin's saved data).
//   run(label, fn): everything rec()-ed while fn runs becomes ONE undo step; the last `keep` (10) steps are kept in
//   state.undo.
//   rec(op): note an op inside run(); ignored outside one. The plugin decides what an op is and how to reverse it.
//   pop() -> the last step { at, label, ops } or null (state is changed; the caller saves after undoing).
//   getLast() -> the last step without taking it, or null.
//   count() -> how many steps can be undone.
// createLineLog({ io, path, title, now, onLine }): append(line) adds "- <day> <time> line" to a note (io.read /
// io.write).

/** One write that can be reversed; the plugin decides what its own ops hold. */
type UndoOp = { kind: string; [detail: string]: any };

/** One undo step: everything recorded during a single run(). */
interface UndoStep {
  at: string;
  label: string;
  ops: UndoOp[];
}

/** The vault store that undoRecordingStore wraps and undoApply reverses writes on. */
interface UndoStore {
  read(path: string): Promise<string>;
  exists(path: string): Promise<boolean>;
  edit(path: string, change: (text: string) => string): Promise<any>;
  editFrontmatter(path: string, change: (data: any) => any): Promise<any>;
  create(path: string, text: string): Promise<string | void>;
  trash(path: string): Promise<any>;
  move(path: string, to: string): Promise<string | void>;
}

const DEFAULT_KEEP = 10;
const CLOCK_PAD = 2;

function createUndoLog(options: { state: { get(): any; save(): Promise<unknown> }; keep?: number; now?: () => Date }) {
  const keep = options.keep || DEFAULT_KEEP;
  const getNow = () => (options.now ? options.now() : new Date());
  let recordedOps: UndoOp[] | null = null;
  let tail: Promise<unknown> = Promise.resolve();
  async function runOne<T>(label: string, work: () => Promise<T>): Promise<T> {
    recordedOps = [];
    try {
      return await work();
    } finally {
      if (recordedOps.length) {
        const saved = options.state.get();
        saved.undo = (saved.undo || []).concat([{ at: getNow().toISOString(), label, ops: recordedOps }]).slice(-keep);
        await options.state.save();
      }
      recordedOps = null;
    }
  }
  // Runs queue one behind another, so two taps never share a recorder; a failed run does not block the next.
  function run<T>(label: string, work: () => Promise<T>): Promise<T> {
    const result = tail.then(() => runOne(label, work));
    tail = result.catch(() => {
      // Ignored here on purpose: `result` still rejects to this run's own caller; the tail only keeps the queue moving.
    });
    return result;
  }
  const getRec = (undoOp: UndoOp) => {
    if (recordedOps) recordedOps.push(undoOp);
  };
  function pop(): UndoStep | null {
    const saved = options.state.get();
    const steps: UndoStep[] = saved.undo || [];
    const last = steps.pop() || null;
    saved.undo = steps;
    return last;
  }
  const getLast = (): UndoStep | null => (options.state.get().undo || []).slice(-1)[0] || null;
  const count = () => (options.state.get().undo || []).length;
  return { run, rec: getRec, pop, getLast, count };
}

// A vault store that notes what it changes, so a feature's vault writes can be undone (contract: every write is
// logged).
// undoRecordingStore(store, rec) -> a store like `store` whose edit / create / trash / move / editFrontmatter also call
// rec(op).
// Ops are plain JSON: { kind: 'edit', path, old } (the text before, kept once per note per recorder), { kind: 'create',
// path },
// { kind: 'trash', path, old }, { kind: 'move', from, to }. Reading and listing are not recorded. undoApply(store, op)
// reverses one op.
function undoRecordingStore(store: UndoStore, rec: (op: UndoOp) => void): UndoStore {
  const alreadyRecorded = new Set<string>();
  const recording: UndoStore = Object.create(store);
  const getTextBefore = async (path: string): Promise<string | null> => {
    try {
      return await store.read(path);
    } catch (error) {
      return null;
    }
  };
  const recordEdit = async (path: string, doEdit: () => Promise<any>) => {
    const old = alreadyRecorded.has(path) ? null : await getTextBefore(path);
    const result = await doEdit();
    if (old !== null) {
      alreadyRecorded.add(path);
      rec({ kind: 'edit', path, old });
    }
    return result;
  };
  recording.edit = (path, change) => recordEdit(path, () => store.edit(path, change));
  recording.editFrontmatter = (path, change) => recordEdit(path, () => store.editFrontmatter(path, change));
  recording.create = async (path, text) => {
    const realPath = await store.create(path, text);
    rec({ kind: 'create', path: realPath || path });
    return realPath;
  };
  recording.trash = async (path) => {
    const old = await getTextBefore(path);
    await store.trash(path);
    if (old !== null) {
      alreadyRecorded.delete(path);
      rec({ kind: 'trash', path, old });
    }
  };
  recording.move = async (path, destination) => {
    const realPath = await store.move(path, destination);
    rec({ kind: 'move', from: path, to: realPath || destination });
    return realPath;
  };
  return recording;
}

async function undoApply(store: UndoStore, operation: UndoOp | null | undefined): Promise<boolean> {
  const has = async (path: string) => !!(await store.exists(path));
  if (!operation) return false;
  if (operation.kind === 'edit') {
    if (await has(operation.path)) await store.edit(operation.path, () => operation.old);
    else await store.create(operation.path, operation.old);
  } else if (operation.kind === 'create') {
    if (await has(operation.path)) await store.trash(operation.path);
  } else if (operation.kind === 'trash') {
    if (!(await has(operation.path))) await store.create(operation.path, operation.old);
  } else if (operation.kind === 'move') {
    if ((await has(operation.to)) && !(await has(operation.from))) await store.move(operation.to, operation.from);
  } else return false;
  return true;
}

// For a World (kit world.js): run fn with the world's store replaced by a recording one. The recap and jobs lists are
// state, not notes,
// but a merge or a filing moves them, so one snapshot of them is noted too (kind 'state'). undoWorldOp reverses any op
// made this way.
async function undoRecordWorld<T>(worldArg: any, rec: (op: UndoOp) => void, work: () => Promise<T>): Promise<T> {
  const world = worldArg;
  const realStore = world.store;
  const snapshot = () =>
    JSON.stringify({
      recent: (world.state && world.state.recent) || [],
      jobs: (world.state && world.state.jobs) || {}
    });
  const snapshotBefore = snapshot();
  world.store = undoRecordingStore(realStore, rec);
  try {
    return await work();
  } finally {
    world.store = realStore;
    if (snapshot() !== snapshotBefore) rec({ kind: 'state', was: snapshotBefore });
  }
}

function restoreWorldState(worldStateArg: any, was: any): void {
  const worldState = worldStateArg;
  if (worldState && Array.isArray(worldState.recent))
    worldState.recent.splice(0, worldState.recent.length, ...was.recent);
  if (worldState && worldState.jobs) {
    for (const key of Object.keys(worldState.jobs)) delete worldState.jobs[key];
    Object.assign(worldState.jobs, was.jobs);
  }
}

async function undoWorldOp(world: any, operation: UndoOp | null | undefined): Promise<void> {
  if (!operation) return;
  if (operation.kind === 'state') {
    restoreWorldState(world.state, JSON.parse(operation.was));
    if (world.saveState) await world.saveState();
    return;
  }
  if (await undoApply(world.store, operation)) {
    if (typeof world.markDirty === 'function')
      for (const path of [operation.path, operation.from, operation.to]) if (path) world.markDirty(path);
    if (typeof world.sync === 'function') await world.sync();
  }
}

function createLineLog(options: {
  io: { read(path: string): Promise<string>; write(path: string, text: string): Promise<unknown> };
  path: string | (() => string);
  title?: string;
  now?: () => Date;
  onLine?: (line: string) => void;
}) {
  const pad = (count: number) => String(count).padStart(CLOCK_PAD, '0');
  const getNow = () => (options.now ? options.now() : new Date());
  async function append(line: string): Promise<void> {
    const date = getNow();
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const stamp = `- ${day} ${pad(date.getHours())}:${pad(date.getMinutes())} `;
    const path = typeof options.path === 'function' ? options.path() : options.path;
    let text = '';
    try {
      text = await options.io.read(path);
    } catch (error) {
      text = options.title || '';
    }
    await options.io.write(path, text.replace(/\n*$/, '\n') + stamp + line + '\n');
    if (options.onLine) options.onLine(stamp + line);
  }
  return { append };
}
if (typeof module !== 'undefined')
  module.exports = { createUndoLog, createLineLog, undoRecordingStore, undoApply, undoRecordWorld, undoWorldOp };
