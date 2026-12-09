// caps: none
// Bolts (pure): how many times each inbox file's AI call has timed out. A paid call that times out cannot be
// cancelled (Obsidian's requestUrl has no abort), so it may still be billed; the filer gives up on a file after
// TIMEOUT_LIMIT timeouts. The count lives in memory for as long as the plugin is loaded (the plugin keeps one and
// hands it to every filer run) and starts again at a restart: a restart is the user's own act, so the worst case is
// three more tries per restart, never an endless loop.
// createTimeoutCount() -> { add(key) -> the new count, clear(key) }; TIMEOUT_LIMIT
// Tested in Node (test/atomic-filer/timeout-stops-after-three.test.js).

const TIMEOUT_LIMIT = 3;

function createTimeoutCount() {
  const counts = new Map<string, number>();
  return {
    add(key: string): number {
      const next = (counts.get(key) || 0) + 1;
      counts.set(key, next);
      return next;
    },
    clear(key: string): void {
      counts.delete(key);
    }
  };
}

if (typeof module !== 'undefined') module.exports = { createTimeoutCount, TIMEOUT_LIMIT };
