// caps: network
// Loom Personal's calendar refresh: when the Apple calendar feed is fetched, and the "Refresh calendar" command.
// Fetches once when the layout is ready, every 30 minutes while Obsidian is open, and when the window comes back after
// 10 minutes or more hidden (its own visibilitychange listener, the event the engine check-in uses: plugin.js is at its
// line limit). The feed bolt never fetches more than once per 5 minutes and never retries.
// The link is read from the plugin's saved settings under CALENDAR_LINK_KEY (until the settings field exists it is
// simply unset). It is never logged and never shown: notices carry the bolt's calm messages only.
// Each calendar's last good copy is kept on plugin.calendarCopies (calendar-copy-keeper.js), read from the saved files
// when the layout is ready; Home's Today card draws from them.
// registerCalendarRefresh(plugin, { Notice, request?, now?, setInterval?, document? })
//   -> { refreshNow, trackVisibility, idle, clear, restart }
// Test: test/calendar-refresh.test.js
const { createCalendarFeed } = require('../../../bolts/src/calendar-feed/calendar-feed.ts');
const { kitRequest } = require('../../../bolts/src/obsidian-io/obsidian-io.ts');
const { createCopyKeeper } = require('./calendar-copy-keeper.js');
const { makeRestart } = require('./calendar-restart.js');

const CALENDAR_LINKS_KEY = 'calendarLinks'; // a list: [{ link, name }], one entry per calendar
const NO_LINK_NOTICE = 'No calendar link set';
const REFRESH_EVERY_MS = 1800000; // 30 minutes
const HIDDEN_LONG_MS = 600000; // 10 minutes
const UNREACHED_NOTICE = 'The calendar could not be reached.';
const NOTICE_BY_STATUS = {
  fetched: 'Calendar refreshed.',
  throttled: 'Calendar was refreshed a moment ago.'
};

/** @param {{ status: string, message: string }[]} results @returns {string} one plain sentence, never the link */
function getNoticeFor(results) {
  if (!results.length) return NO_LINK_NOTICE;
  const problem = results.find((result) => result.status === 'refused' || result.status === 'failed');
  if (problem) return problem.message;
  return results.some((result) => result.status === 'fetched') ? NOTICE_BY_STATUS.fetched : NOTICE_BY_STATUS.throttled;
}

/** @param {any} plugin @returns {any[]} the saved links, one for each calendar (the plain text of the link) */
function getSavedLinks(plugin) {
  const saved = plugin.settings && plugin.settings[CALENDAR_LINKS_KEY];
  return Array.isArray(saved) ? saved.map((entry) => entry && entry.link) : [];
}

/** @param {any} parts @returns {any} the feed (and cache file) of one calendar: -2, -3... for the later ones */
function makeFeed({ plugin, deps, getNow, index }) {
  return createCalendarFeed({
    request: deps.request || kitRequest,
    adapter: plugin.app.vault.adapter,
    folder: () => plugin.manifest.dir,
    slot: index ? `-${index + 1}` : '',
    now: getNow
  });
}

/** @param {any} plugin @param {any} deps @returns {object} */
function registerCalendarRefresh(plugin, deps) {
  const { Notice } = deps;
  const getNow = deps.now || Date.now;
  const startTimer = deps.setInterval || globalThis.setInterval;
  const documentRef = deps.document || globalThis.document;
  // one feed (and one cache file) per saved calendar: the first keeps the plain name, the others get -2, -3...
  const feeds = [];
  const getFeed = (index) => feeds[index] || (feeds[index] = makeFeed({ plugin, deps, getNow, index }));
  const getLinks = () => getSavedLinks(plugin);
  let hiddenSince = null;
  const running = new Set(); // every refresh still out, so a restart waits for all of them, not only the latest
  const copies = createCopyKeeper(plugin); // plugin.calendarCopies, for Home's Today card

  const runRefresh = async (isManual) => {
    try {
      const links = getLinks();
      const results = [];
      for (const [index, link] of links.entries()) {
        const result = await getFeed(index).refresh(link);
        copies.keepFetched(index, result);
        results.push(result);
      }
      if (isManual) new Notice(getNoticeFor(results));
    } catch (error) {
      console.warn('Loom Personal: the calendar refresh failed'); // not the error: its text could hold the link
      if (isManual) new Notice(UNREACHED_NOTICE);
    }
  };
  const refreshNow = (isManual) => {
    const run = runRefresh(isManual);
    running.add(run);
    run.then(() => running.delete(run));
    return run;
  };

  const trackVisibility = (isHidden) => {
    if (isHidden) {
      if (hiddenSince === null) hiddenSince = getNow();
      return;
    }
    const isHiddenLong = hiddenSince !== null && getNow() - hiddenSince >= HIDDEN_LONG_MS;
    hiddenSince = null;
    if (isHiddenLong) refreshNow(false);
  };

  plugin.addCommand({ id: 'refresh-calendar', name: 'Refresh calendar', callback: () => refreshNow(true) });
  plugin.app.workspace.onLayoutReady(async () => {
    await copies.loadSaved(getLinks(), getFeed); // saved copies first: Home has something to draw before the fetch
    return refreshNow(false);
  });
  plugin.registerInterval(startTimer(() => refreshNow(false), REFRESH_EVERY_MS));
  plugin.registerDomEvent(documentRef, 'visibilitychange', () => trackVisibility(documentRef.hidden));
  const waitIdle = async () => {
    while (running.size) await Promise.all([...running]);
  };
  const restart = makeRestart({ feeds, getFeed, getLinks, copies, refreshNow, waitIdle });
  return {
    refreshNow,
    trackVisibility,
    idle: waitIdle,
    restart,
    clear: () => Promise.all(feeds.map((feed) => feed.clear()))
  };
}

if (typeof module !== 'undefined') module.exports = { registerCalendarRefresh, CALENDAR_LINKS_KEY };
