// caps: none
// Timers that stop with the view or plugin that started them. startTimeout / startFrame run the callback at the very
// same time as setTimeout / requestAnimationFrame would (same delay, same frame, same order); the difference is that
// when the owner (an Obsidian Component: a view, a plugin) unloads, every timer still waiting is cleared, so nothing
// fires into a closed view. One clear is registered per owner (not one per timer), and a timer that has fired is
// forgotten at once, so a long-open view collects nothing. Both return the timer's id, so a site that clears its own
// timer early keeps working; clearing twice, or after the timer fired, is safe.
// A start after the owner unloaded is dropped (returns 0): an async step that wakes after a close must not draw.
// startTimeout without an owner (a helper that a Node test or a tool calls with none), or with one that has no
// register function, is a plain setTimeout. stopTimeout is clearTimeout that also makes the owner forget the id.
// Tested in Node: tapestry/test/pieces/owned-timers.test.js.

type Owner = { register: (clear: () => void) => unknown };
type Pending = { timeouts: Set<any>; frames: Set<any>; isGone: boolean };

const pendingByOwner = new WeakMap<object, Pending>();

/** The owner's list of waiting timers; the first call registers the one clear that runs when the owner unloads.
 * An owner with no register function has no list (undefined): its timers are plain ones. */
function getPending(owner: Owner): Pending | undefined {
  const known = pendingByOwner.get(owner);
  if (known) return known;
  if (typeof owner.register !== 'function') return undefined;
  const pending: Pending = { timeouts: new Set(), frames: new Set(), isGone: false };
  pendingByOwner.set(owner, pending);
  owner.register(() => {
    pending.isGone = true;
    for (const timerId of pending.timeouts) clearTimeout(timerId);
    for (const timerId of pending.frames) cancelAnimationFrame(timerId);
    pending.timeouts.clear();
    pending.frames.clear();
  });
  return pending;
}

/** setTimeout that is cleared when the owner unloads. Returns the timer id (0 when the owner is already gone). */
function startTimeout(owner: Owner | undefined, run: () => void, delayMs?: number): any {
  const pending = owner && getPending(owner);
  if (!pending) return setTimeout(run, delayMs);
  if (pending.isGone) return 0;
  const timerId = setTimeout(() => {
    pending.timeouts.delete(timerId);
    run();
  }, delayMs);
  pending.timeouts.add(timerId);
  return timerId;
}

/** clearTimeout for a timer from startTimeout: the owner forgets it at once (not only when it closes). Safe with no
 * owner, an unknown id, twice, or after the timer fired. */
function stopTimeout(owner: Owner | undefined, timerId: any): void {
  clearTimeout(timerId);
  if (owner) pendingByOwner.get(owner)?.timeouts.delete(timerId);
}

/** requestAnimationFrame that is cancelled when the owner unloads. Returns the frame id (0 when the owner is gone). */
function startFrame(owner: Owner, run: (time: number) => void): number {
  const pending = getPending(owner);
  if (!pending) return requestAnimationFrame(run);
  if (pending.isGone) return 0;
  const timerId = requestAnimationFrame((time) => {
    pending.frames.delete(timerId);
    run(time);
  });
  pending.frames.add(timerId);
  return timerId;
}

if (typeof module !== 'undefined') module.exports = { startTimeout, startFrame, stopTimeout };
