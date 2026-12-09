// caps: none
// Shuttle (mapping): the write queue of the Scratch page. Every read-change-write of the page file goes through
// runInPageQueue with the page's path, so two changes that overlap (a swipe, a paste, the phone drain, the 14-day
// rest) run one after the other and both land, instead of the second one writing over the first. One queue per path.
// A task that fails passes its failure to its own caller only; the ones behind it still run. Tested in Node
// (test/home/scratch-page-queue.test.js). The queues sit in the registry both plugins share (shared-page-state.ts), so
// Loom Personal's writes and Loom-Pages' writes to one page still run one after the other.
const { getSharedPageState } = require('./shared-page-state.ts');

/** @param pagePath the page's path (the queue key) @param task the whole read-change-write
 * @returns what the task returns (or throws), once every task queued before it has finished */
function runInPageQueue<T>(pagePath: string, task: () => Promise<T>): Promise<T> {
  const tails = getSharedPageState().queueTails;
  const previous = tails.get(pagePath) || Promise.resolve();
  const run = previous.then(task);
  const tail = run.then(
    () => undefined,
    () => undefined
  );
  tails.set(pagePath, tail);
  // (a page with nothing waiting leaves no entry behind)
  tail.then(() => {
    if (tails.get(pagePath) === tail) tails.delete(pagePath);
  });
  return run;
}

if (typeof module !== 'undefined') module.exports = { runInPageQueue };
