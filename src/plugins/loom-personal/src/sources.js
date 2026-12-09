// caps: network, outside-vault
// Loom Personal's sources: one list, one start. PERSONAL_SOURCES is in the start card's order; each record is
// { id, start(plugin, deps) -> its controller or null, page: the tapestry SOURCE_PAGE }.
// startSources(plugin, deps) starts each source (in START_ORDER, not list order) and sets plugin.sources = [{ id,
// record, controller }] in list order. It keeps the aliases plugin.youtube and plugin.calendar (the Loom panel and
// others read them), set from the controllers.
// Tapestry's Sources pages read plugin.sources at run time. Test: test/sources.test.js
const { CALENDAR_SOURCE } = require('./sources/calendar-source.js');
const { YOUTUBE_SOURCE } = require('./sources/youtube-source.js');
const { BOARDS_SOURCE } = require('./sources/boards-source.js');
const { CLIPS_SOURCE } = require('./sources/clips-source.js');

const PERSONAL_SOURCES = [CALENDAR_SOURCE, YOUTUBE_SOURCE, BOARDS_SOURCE, CLIPS_SOURCE];

// The order the sources START in (commands, timers, layout-ready jobs): YouTube, then the calendar, as before the list
// existed. Apart from PERSONAL_SOURCES, whose order is the Sources page order and must not change.
const START_ORDER = ['youtube', 'calendar', 'boards', 'clips'];

/** @param {any} entries @param {string} sourceId @returns {any} the controller of the source with this id, or null */
const getController = (entries, sourceId) =>
  (entries.find((entry) => entry.id === sourceId) || { controller: null }).controller;

/** @param {any} plugin @param {any} deps @returns {{ id: string, record: any, controller: any }[]} plugin.sources */
function startSources(plugin, deps) {
  const rank = (record) => (START_ORDER.includes(record.id) ? START_ORDER.indexOf(record.id) : START_ORDER.length);
  const controllers = new Map(
    [...PERSONAL_SOURCES]
      .sort((left, right) => rank(left) - rank(right))
      .map((record) => [record.id, record.start(plugin, deps)])
  );
  const entries = PERSONAL_SOURCES.map((record) => ({ id: record.id, record, controller: controllers.get(record.id) }));
  Object.assign(plugin, {
    sources: entries,
    youtube: getController(entries, 'youtube'),
    calendar: getController(entries, 'calendar')
  });
  return entries;
}

if (typeof module !== 'undefined') module.exports = { PERSONAL_SOURCES, startSources };
