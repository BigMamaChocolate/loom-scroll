// caps: none
// Shuttle: tells Home when a note's `status` property changed (a project closed, a task done). Such a change is one
// decision, not typing, so Home need not wait for a quiet spell before it draws (home-events.ts waits 2 s).
//   makeStatusWatch(app) -> { hasChanged(path, cache) -> boolean }
//   settleOnStatusChange(watch, events, { path, cache }): settles the queued events now when the status changed
// The watch knows each note's status from the metadata cache when it starts and after every change it is asked about.
// A note it has not seen before counts as changed only when its status is not empty.
// Pure apart from reading the cache it is given. Tested in Node: test/home/home-status-watch.test.js.
type Cache = { frontmatter?: { status?: unknown } } | null | undefined;
type App = {
  vault: { getMarkdownFiles: () => { path: string }[] };
  metadataCache: { getFileCache: (file: { path: string }) => Cache };
};
type Watch = { hasChanged: (path: string, cache: Cache) => boolean };

/** @returns {string} the status property as plain lower-case text ('' when there is none) */
const getStatusOf = (cache: Cache): string =>
  String((cache && cache.frontmatter && cache.frontmatter.status) || '').toLowerCase();

/** @param app Obsidian's app @returns the watch, seeded with every note's status as it is now */
function makeStatusWatch(app: App): Watch {
  const known = new Map<string, string>();
  for (const file of app.vault.getMarkdownFiles())
    known.set(file.path, getStatusOf(app.metadataCache.getFileCache(file)));
  return {
    /** @returns {boolean} whether this note's status is not the one last known for it (and remembers the new one) */
    hasChanged(path: string, cache: Cache): boolean {
      const status = getStatusOf(cache);
      const before = known.has(path) ? known.get(path) : '';
      known.set(path, status);
      return status !== before;
    }
  };
}

/** A note changed: when its status did, the queued events settle now (the cards redraw) instead of after the quiet. */
function settleOnStatusChange(watch: Watch, events: any, change: { path: string; cache: Cache }): void {
  if (!watch.hasChanged(change.path, change.cache)) return;
  events.settle().catch((error: unknown) => console.error('Home: a status change could not be settled', error));
}

if (typeof module !== 'undefined') module.exports = { makeStatusWatch, getStatusOf, settleOnStatusChange };
