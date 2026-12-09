// caps: network
// The calendar as a source: its start (the "Refresh calendar" command and the 30-minute refresh) and its settings page.
// start(plugin, deps) -> the calendar controller (refreshNow, restart, ...); it is plugin.calendar
const { registerCalendarRefresh } = require('../calendar-refresh.js');
const { SOURCE_PAGE } = require('../../../../tapestry/src/settings/calendar-pages.ts');

const CALENDAR_SOURCE = {
  id: 'calendar',
  start: (plugin, deps) => registerCalendarRefresh(plugin, deps),
  page: SOURCE_PAGE
};

if (typeof module !== 'undefined') module.exports = { CALENDAR_SOURCE };
