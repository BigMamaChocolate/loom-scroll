// caps: none
// Shuttle: Work Home's events (V1b): note changes and the day change become Loom emits. Pure apart from the timer it is
// given; tested in Node (test/home-events.test.js).
// whHomeEvents({ loom, channels, today, setTimer, clearTimer, quietMs?, isUnchanged? }) -> { note(kind, path, old?),
// dayCheck(), startDay(jobIds), settle(), cancel() }
//   note: kind is 'changed' | 'renamed' | 'deleted' (Obsidian's modify/metadata changed, rename, delete); only .md
//   paths count.
//   After 2 s of quiet (quietMs) settle() emits the queued events once each (note-changed / note-renamed /
//   note-deleted) in one loom.emitMany, so the notes are listed once for the burst,
//   runs loom.flush() so the
//   jobs rerun now, then channels.refresh(paths): the open Work Home redraws the cards whose notes changed.
//   log(text): where a failed note check or a failed settle is written (the console when left out).
//   isUnchanged(path) -> Promise<boolean>: a change whose text is the one last read is dropped (nothing wakes).
//   dayCheck(): emits day-started when today() differs from the last day it saw (the first call counts).
//   startDay(jobIds): the day check of a start, called once the start run has run the rule jobs. It records today and
//   emits day-started for each listed job alone ({ job }), so only those wake (the model jobs, which wake on a day
//   change and in no other way); every other job has just run. A day check that already ran leaves it nothing to do.
//   The dayCheck that follows, on the same day, emits nothing; on a new date it emits day-started for every job.
const EVENT_OF = { changed: 'note-changed', renamed: 'note-renamed', deleted: 'note-deleted' };
const QUIET_MS = 2000;
const getMessageOf = (error) => (error && error.message) || String(error);
// A note whose check fails (unreadable) is logged and left out; the rest of the burst goes on.
async function isDropped(item, deps, log) {
  if (item.event !== 'note-changed' || !deps.isUnchanged) return false;
  try {
    return await deps.isUnchanged(item.path);
  } catch (error) {
    log('a changed note could not be checked (' + item.path + '): ' + getMessageOf(error));
    return true;
  }
}
async function runStage(what, log, stage) {
  try {
    await stage();
  } catch (error) {
    log(what + ': ' + getMessageOf(error));
  }
}
/**
 * @param {{ loom: { emit(event: string, payload: any): Promise<any>, emitMany(events: { event: string, payload:
 * any }[]): Promise<any>, flush(): Promise<any> }, channels: {
 * refresh(paths: string[]): void }, today(): string, setTimer(fn: () => void, ms: number): any, clearTimer(handle:
 * any): void, quietMs?: number, isUnchanged?(path: string): Promise<boolean>, log?(text: string): void }} deps
 */
function getWhHomeEvents(deps) {
  /** @type {Map<string, { event: string, path: string, old?: string }>} */
  let queue = new Map();
  let timer = null;
  let lastDay = null;
  const log = deps.log || ((text) => console.warn('Loom:', text));

  function cancel() {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
    queue = new Map();
  }

  async function settle() {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
    const queued = Array.from(queue.values());
    queue = new Map();
    if (!queued.length) return;
    const paths = new Set();
    const emits = [];
    for (const item of queued) {
      if (await isDropped(item, deps, log)) continue;
      emits.push({ event: item.event, payload: item.old ? { path: item.path, old: item.old } : { path: item.path } });
      paths.add(item.path);
      if (item.old) paths.add(item.old);
    }
    // each stage logs its own failure and the next still runs, so the cards redraw for the notes that came through
    await runStage('the note events could not be emitted', log, () => deps.loom.emitMany(emits));
    await runStage('the jobs could not be flushed', log, () => deps.loom.flush());
    await runStage('the cards could not be refreshed', log, () => deps.channels.refresh(Array.from(paths)));
  }

  function getNote(kind, path, old) {
    if (!EVENT_OF[kind] || typeof path !== 'string' || !/\.md$/i.test(path)) return;
    queue.set(kind + '|' + path + '|' + (old || ''), { event: EVENT_OF[kind], path, old });
    if (timer !== null) deps.clearTimer(timer);
    timer = deps.setTimer(() => {
      settle().catch((error) => {
        // a failed settle is logged here; the next change settles again
        log('the note changes could not be settled: ' + getMessageOf(error));
      });
    }, deps.quietMs || QUIET_MS);
  }

  async function checkDay() {
    const day = deps.today();
    if (day === lastDay) return;
    lastDay = day;
    await deps.loom.emit('day-started', {});
  }

  async function startDay(jobIds: string[]) {
    if (lastDay !== null) return;
    lastDay = deps.today();
    for (const job of jobIds) await deps.loom.emit('day-started', { job });
  }

  return { note: getNote, dayCheck: checkDay, startDay, settle, cancel };
}

if (typeof module !== 'undefined') module.exports = { getWhHomeEvents };
