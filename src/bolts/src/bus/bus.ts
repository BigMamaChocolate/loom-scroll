// caps: none
// Bolts (model): the one in-app event bus. Events: note-changed, note-renamed, note-deleted, day-started, asked,
// hub-record, recording-done (payloads in dev/docs/loom-contracts.md). Nothing listens on a network port.
// createLoomBus() -> { on(event, listener) -> stopListening, emit(event, payload) }.
// A listener that throws or rejects is passed to onError and never stops the others.

type Listener = (payload: unknown) => unknown;

interface LoomBusOptions {
  onError?: (error: unknown, event: string) => void;
}

function createLoomBus(options: LoomBusOptions = {}) {
  const listenersByEvent = new Map<string, Set<Listener>>();

  function on(event: string, listener: Listener) {
    if (!listenersByEvent.has(event)) listenersByEvent.set(event, new Set());
    listenersByEvent.get(event).add(listener);
    return () => listenersByEvent.get(event).delete(listener);
  }

  function reportError(error: unknown, event: string) {
    if (options.onError) options.onError(error, event);
  }

  function emit(event: string, payload?: unknown) {
    for (const listener of Array.from(listenersByEvent.get(event) || [])) {
      try {
        Promise.resolve(listener(payload)).catch((error) => reportError(error, event));
      } catch (error) {
        reportError(error, event);
      }
    }
  }

  return { on, emit };
}

if (typeof module !== 'undefined') module.exports = { createLoomBus };
