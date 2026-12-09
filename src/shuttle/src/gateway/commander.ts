// caps: none
// Shuttle (view-model) to Bolts: runs a tap as one undo step. Used by createLoom (core.js).
// makeLoomCommander(env) -> { command(cmd) -> { done, said?, error? }, undoLast(label?) -> { done, label?, error? } }.
//   undoLast(label) only undoes a last step with that label, and refuses (leaving the step) when a note it wrote has
//   changed since. A last step with another label is refused in words that name it ("The last step was a task, not a
//   sort.", undo-step-words.ts).
//   env needs: io { read, write }, store, decisions, undo { run, rec, pop, getLast }, jobs, conv, words, chat, now(),
//   log(text),
//   emit, save?(), folders?() (the saved vault folder names; handed to a job's apply as ctx.folders).
// done | never | later | keep only record a decision (cmd.ctx.until sets the end of a later; default one day). Any
// other action goes
// to the job of the first finding it names (except card-note, the Note button of any card: card-note.ts, no job):
// job.apply(cmd, ctx) -> { writes: [{ path, before, after }], said? }
// (ctx.findings = every finding the command names, for a card that holds more than one; ctx.read and ctx.exists are the
// io's, so a job can pick a free name for a note it makes). Each
// write is
// refused (nothing written) unless the note still holds `before`; after the check every write is recorded as
// { kind: 'edit', path, old } and made, all inside one undo.run, so one undo restores the text byte for byte.
// A write whose `before` is not a text is a new note: made when env.io can create, trash and say what exists (else
// refused), recorded as { kind: 'create', path, after }, and trashed again by the same undo step. A write that fails
// undoes the ones before it.
// The write rules live in loomWriter (writer.js).
// kit requires (dev/tools/to-modules.js)
const { loomCheck } = require('../../../bolts/src/contracts/contracts.ts');
const { loomWriter } = require('../../../bolts/src/writer/writer.ts');
const { applyCardNote } = require('../../../bolts/src/card-note/card-note.ts');
const { getUndoRefusal } = require('./undo-step-words.ts');
/** What a job's apply is handed: the findings the command names, the io's read and exists, and the wiring's parts. */
function getApplyContext(env, findings) {
  return {
    findings,
    read: env.io.read,
    exists: env.io.exists,
    now: env.now(),
    conv: env.conv,
    words: env.words,
    chat: env.chat,
    folders: env.folders ? env.folders() : undefined, // (the saved vault folder names, read at each tap)
    say: env.log,
    signal: { stopped: false }
  };
}

/** What runs a command: Note on any card is no job's work (its own note, or a new Scratch note, takes the line). */
function getApplier(cmd, job) {
  if (cmd.actionId === 'card-note') return applyCardNote;
  return job && job.apply ? job.apply.bind(job) : null;
}

/**
 * @param {any} env
 */
function makeLoomCommander(env) {
  const STATUS_OF = { done: 'done', never: 'never', later: 'later', keep: 'kept' };
  const ONE_DAY_MS = 86400000;

  function getDecide(cmd, status) {
    const was = env.decisions.get(cmd.key);
    const decision: { status: any; at: any; until?: number } = { status, at: env.now() };
    if (status === 'later') decision.until = typeof cmd.ctx.until === 'number' ? cmd.ctx.until : env.now() + ONE_DAY_MS;
    env.undo.rec({ kind: 'decision', key: cmd.key, was });
    return env.decisions.set(cmd.key, decision).then(() => ({ done: true }));
  }

  const writer = loomWriter(env);
  async function act(cmd) {
    const cited = cmd.findingIds.map((findingId) => env.store.byId(findingId)).filter(Boolean);
    const job = cited[0] && env.jobs.get(cited[0].job);
    const apply = getApplier(cmd, job);
    if (!apply) return { done: false, error: 'nothing can do that action' };
    const outcome = await apply(cmd, getApplyContext(env, cited));
    if (outcome && outcome.error) return { done: false, error: outcome.error };
    const writes = (outcome && outcome.writes) || [];
    const refused = await writer.check(writes);
    if (refused) return { done: false, error: refused.error, path: refused.path };
    const failed = await writer.writeAll(writes);
    return failed || { done: true, said: outcome && outcome.said, paths: writes.map((write) => write.path) };
  }

  async function getCommand(cmd) {
    const problems = loomCheck.command(cmd);
    if (problems.length) return { done: false, error: problems.join('; ') };
    let result: Record<string, any> = { done: false };
    await env.undo.run((cmd.ctx && cmd.ctx.title) || cmd.key, async () => {
      result = STATUS_OF[cmd.actionId] ? await getDecide(cmd, STATUS_OF[cmd.actionId]) : await act(cmd);
    });
    for (const path of result.paths || []) await env.emit('note-changed', { path });
    return result;
  }

  async function undoLast(label?: string) {
    const last = env.undo.getLast ? env.undo.getLast() : null;
    if (!last) return { done: false };
    if (label && last.label !== label) return { done: false, error: getUndoRefusal(last, label) };
    for (const operation of last.ops) {
      const stale = await writer.getStale(operation);
      if (stale) return { done: false, error: stale.error, path: stale.path };
    }
    const step = env.undo.pop();
    for (const operation of step.ops.slice().reverse()) await writer.replay(operation);
    if (env.save) await env.save();
    const touched = step.ops.filter((each) => each.kind === 'edit' || each.kind === 'create' || each.kind === 'trash');
    for (const operation of touched) await env.emit('note-changed', { path: operation.path });
    return { done: true, label: step.label };
  }

  return { command: getCommand, undoLast };
}

if (typeof module !== 'undefined') module.exports = { makeLoomCommander };
