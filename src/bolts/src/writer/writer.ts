// caps: notes-write
// Bolts (model): the vault writes behind a command. Used by makeLoomCommander (commander.js).
// loomWriter(environment) -> { check(writes) -> null | { path, error }, writeAll(writes) -> null | { done: false, error
// }, replay(operation) }.
//   environment needs: io { read, write }, decisions, undo { rec }, log(text).
// check: every write must name a note that still holds `before` (a text). A new note (no `before`) needs an io that can
// create, trash and say what exists; its name must be free (also among the writes), else it is refused.
// writeAll: an edit goes through io.replace when the io has it (re-checks the text at the moment of writing; a changed
// note is refused: { done: false, error }), else io.write. Records { kind: 'edit', path, old, after } for each write as
// it is made (so one undo restores the text), or
// { kind: 'create', path, after } for a new note, or { kind: 'trash', path, old } for a note sent to the trash
// (`shouldTrash: true`; the undo makes it again with that text); if one fails, the ones before it are put back and the
// failure is returned.
// replay(operation): puts one recorded operation back (an edit's old text, a created note trashed, or a decision as it
// was).
// getStale(operation) -> null | { path, error }: an edit or created note that no longer holds what the write left there
// (so putting `old` back, or trashing it, would wipe a later edit).

interface NoteWrite {
  path: string;
  before?: string;
  after?: string;
  // a write with moveTo moves the file (a note or a picture) instead of writing it
  moveTo?: string;
  // a write with shouldTrash sends the note to Obsidian's trash (recoverable); `before` is the text it must still hold
  shouldTrash?: boolean;
}

// TODO(contract: undo log record): the operation shape is read back by the undo log, so it stays loose
interface RecordedOperation {
  kind: string;
  path?: string;
  old?: string;
  after?: string;
  from?: string;
  to?: string;
  key?: string;
  was?: unknown;
}

// TODO(contract: createLoom wiring in shuttle/shared/gateway/commander): the environment keys are named by their
// callers
interface WriterEnvironment {
  io: {
    read: (path: string) => Promise<string>;
    write: (path: string, text: string) => Promise<unknown>;
    // (optional) writes `after` only if the note still holds `before` at that moment; false = refused, note untouched
    replace?: (path: string, before: string, after: string) => Promise<boolean>;
    create?: (path: string, text: string) => Promise<unknown>;
    trash?: (path: string) => Promise<unknown>;
    exists?: (path: string) => Promise<boolean>;
    move?: (from: string, to: string) => Promise<unknown>;
  };
  decisions: any;
  undo: { rec: (operation: RecordedOperation) => void };
  log: (text: string) => void;
}

async function getMoveProblem(environment: WriterEnvironment, write: NoteWrite, taken: Set<string>): Promise<string> {
  if (!environment.io.move || !environment.io.exists) return 'a file cannot be moved by a command yet';
  if (!(await environment.io.exists(write.path))) return 'the file is not there any more';
  if (typeof write.before === 'string' && (await environment.io.read(write.path)) !== write.before)
    return 'the note changed since the card was made';
  if (taken.has(write.moveTo) || (await environment.io.exists(write.moveTo)))
    return 'a file by that name is already there';
  return '';
}

const CHANGED = 'the note changed since the card was made';

const canCreate = (environment: WriterEnvironment): boolean =>
  !!(environment.io.create && environment.io.trash && environment.io.exists);

/** Why a note cannot be sent to the trash ('' when it can): the io must trash and create, the note must be as read. */
async function getTrashProblem(environment: WriterEnvironment, write: NoteWrite): Promise<string> {
  if (!environment.io.trash || !environment.io.create) return 'a note cannot be trashed by a command yet';
  const isHeld = typeof write.before === 'string' && (await environment.io.read(write.path)) === write.before;
  return isHeld ? '' : CHANGED;
}

/** Why a write cannot be made ('' when it can); a new note or a move adds its path to the names taken. */
async function getWriteProblem(environment: WriterEnvironment, write: NoteWrite, taken: Set<string>): Promise<string> {
  if (write.moveTo) {
    const problem = await getMoveProblem(environment, write, taken);
    if (!problem) taken.add(write.moveTo);
    return problem;
  }
  if (write.shouldTrash) return getTrashProblem(environment, write);
  if (typeof write.before !== 'string') {
    if (!canCreate(environment)) return 'a new note cannot be written by a command yet';
    if (taken.has(write.path) || (await environment.io.exists(write.path)))
      return 'a note by that name is already there';
    taken.add(write.path);
    return '';
  }
  return (await environment.io.read(write.path)) === write.before ? '' : CHANGED;
}

/** Writes an edit's text; a host with replace re-checks the note at the moment of writing and refuses a changed one. */
async function putText(environment: WriterEnvironment, write: NoteWrite, path: string): Promise<void> {
  const { before, after } = write;
  if (!environment.io.replace || typeof before !== 'string') return void (await environment.io.write(path, after));
  if (!(await environment.io.replace(path, before, after))) throw new Error(CHANGED);
}

/** Makes one write (a move, with new text if it has some, a new note or an edit) and returns what undoes it. */
async function getMade(environment: WriterEnvironment, write: NoteWrite): Promise<RecordedOperation[]> {
  if (write.shouldTrash) {
    await environment.io.trash(write.path);
    return [{ kind: 'trash', path: write.path, old: write.before }];
  }
  if (write.moveTo) {
    await environment.io.move(write.path, write.moveTo);
    const moved = { kind: 'move', from: write.path, to: write.moveTo };
    if (typeof write.after !== 'string') return [moved];
    try {
      await putText(environment, write, write.moveTo);
    } catch (error) {
      // (refused or failed: the file goes back where it was, so nothing is half done)
      await environment.io.move(write.moveTo, write.path);
      throw error;
    }
    return [moved, { kind: 'edit', path: write.moveTo, old: write.before, after: write.after }];
  }
  if (typeof write.before !== 'string') {
    await environment.io.create(write.path, write.after);
    return [{ kind: 'create', path: write.path, after: write.after }];
  }
  await putText(environment, write, write.path);
  return [{ kind: 'edit', path: write.path, old: write.before, after: write.after }];
}

// (exported as loomWriter: that name is part of the Loom contract, the commander and its tests use it)
function makeLoomWriter(environment: WriterEnvironment) {
  async function check(writes: NoteWrite[]) {
    const newPaths = new Set<string>();
    for (const write of writes) {
      const problem = await getWriteProblem(environment, write, newPaths);
      if (problem) return { path: write.path, error: problem };
    }
    return null;
  }

  async function getReplay(operation: RecordedOperation) {
    if (operation.kind === 'edit') await environment.io.write(operation.path, operation.old);
    else if (operation.kind === 'create') {
      if (await environment.io.exists(operation.path)) await environment.io.trash(operation.path);
    } else if (operation.kind === 'trash') {
      // (a note the Loom sent to Obsidian's trash comes back with the text it had)
      if (!(await environment.io.exists(operation.path))) await environment.io.create(operation.path, operation.old);
    } else if (operation.kind === 'move') {
      const isSafe = (await environment.io.exists(operation.to)) && !(await environment.io.exists(operation.from));
      if (isSafe) await environment.io.move(operation.to, operation.from);
    } else if (operation.kind === 'decision')
      await (operation.was
        ? environment.decisions.set(operation.key, operation.was)
        : environment.decisions.clear(operation.key));
    else environment.log('Loom cannot undo a step of kind ' + operation.kind);
  }

  async function writeAll(writes: NoteWrite[]) {
    const madeOperations: RecordedOperation[] = [];
    try {
      for (const write of writes) {
        for (const operation of await getMade(environment, write)) {
          madeOperations.push(operation);
          environment.undo.rec(operation);
        }
      }
    } catch (error) {
      for (const operation of madeOperations.reverse()) await getReplay(operation);
      return { done: false, error: 'writing failed: ' + (error && error.message) };
    }
    return null;
  }

  async function getStale(operation: RecordedOperation) {
    if ((operation.kind !== 'edit' && operation.kind !== 'create') || typeof operation.after !== 'string') return null;
    if (operation.kind === 'create' && !(await environment.io.exists(operation.path))) return null;
    if ((await environment.io.read(operation.path)) === operation.after) return null;
    return { path: operation.path, error: 'the note changed since it was sorted, so it was left as it is' };
  }

  return { check, writeAll, replay: getReplay, getStale };
}

if (typeof module !== 'undefined') module.exports = { loomWriter: makeLoomWriter };
