// caps: none
// Loom Personal: keeps the last good copy of each Apple calendar on plugin.calendarCopies, for Home's Today card
// (host.calendar.copies): [{ text, copiedAt, isOffline }], one per calendar that has a copy. isOffline is true when the
// latest fetch failed, so the card draws from the older copy and says when it is from.
// createCopyKeeper(plugin) -> { keepFetched(index, result), loadSaved(links, getFeed), reset() }
//   reset: forgets every copy (the links changed in Settings)
//   keepFetched: result is what the feed bolt's refresh gave back (its text is the copy, or null for none)
//   loadSaved: reads the copies saved in files (at start, before the first fetch comes back); never throws
// Test: test/calendar-copy-keeper.test.js (and calendar-refresh.test.js, through registerCalendarRefresh)

/** @param {any} plugin @returns {{ keepFetched: Function, loadSaved: Function, reset: Function }} */
function createCopyKeeper(plugin) {
  const bySlot = [];
  Object.assign(plugin, { calendarCopies: [] });
  const keep = (index, copy) => {
    bySlot[index] = copy || undefined;
    Object.assign(plugin, { calendarCopies: bySlot.filter(Boolean) });
  };
  const keepFetched = (index, result) => {
    const isOffline = result.status === 'failed';
    keep(index, result.text && { text: result.text, copiedAt: result.copiedAt, isOffline });
  };
  const loadSaved = async (links, getFeed) => {
    try {
      for (const index of links.keys()) {
        const copy = await getFeed(index).readCopy();
        if (copy) keep(index, { text: copy.text, copiedAt: copy.copiedAt, isOffline: false });
      }
    } catch (error) {
      console.warn('Loom Personal: a saved calendar copy could not be read'); // not the error: it could hold the link
    }
  };
  const reset = () => {
    bySlot.length = 0;
    Object.assign(plugin, { calendarCopies: [] });
  };
  return { keepFetched, loadSaved, reset };
}

if (typeof module !== 'undefined') module.exports = { createCopyKeeper };
