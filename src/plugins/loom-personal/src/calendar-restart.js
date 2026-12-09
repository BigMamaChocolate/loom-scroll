// caps: none
// Loom Personal: starts the calendar refresh over after the saved links changed in Settings (one saved, replaced or
// removed). Every cached copy is deleted first, so a removed link leaves no copy behind; then the links now saved are
// fetched again, in their new places. The feeds list is emptied (the next getFeed makes fresh feeds, with no throttle).
// makeRestart({ feeds, getFeed, getLinks, copies, refreshNow, waitIdle }) -> async function: resolves after the fetch
// Test: test/calendar-restart.test.js

/** @param {any} parts @returns {() => Promise<void>} */
function makeRestart({ feeds, getFeed, getLinks, copies, refreshNow, waitIdle }) {
  return async function runRestart() {
    await waitIdle();
    const slots = Math.max(feeds.length, getLinks().length);
    for (let index = 0; index < slots; index++) await getFeed(index).clear();
    feeds.splice(0);
    copies.reset();
    await refreshNow(false);
  };
}

if (typeof module !== 'undefined') module.exports = { makeRestart };
