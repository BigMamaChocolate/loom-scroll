// caps: none
// Shuttle: what the mappers' host says about the Apple calendar (host.calendar, read by personal-zones-map.ts):
// how many links are saved, the last good copies kept by the refresh (plugin.calendarCopies), Obsidian's Daily notes
// settings. The Next event card shows or hides with its own row on Settings > Cards. The link itself is never passed
// on: only its count.
// getCalendarHost({ settings, copies, dailyNotes }) -> { linkCount, copies, dailyNotes }
// getHostWithCalendar(makeHost, plugin) -> a hostOf function: the host of makeHost plus `startFolder` (the Start here
// folder as named now: tutorial notes there are never "where you left off") and `calendar`
// Test: dev/loom/shuttle/test/home/calendar-host.test.js
const { getCleanCalendarLinks } = require('../look/calendar-links-setting.ts');
const { getFoldersOf } = require('../look/folders-settings.ts');

interface CalendarHostParts {
  settings: any;
  copies?: { text: string; copiedAt: number; isOffline: boolean }[];
  dailyNotes?: { folder?: string; format?: string };
  datedThoughts?: { text: string; date: string }[];
}

function getCalendarHost({ settings, copies, dailyNotes, datedThoughts }: CalendarHostParts) {
  return {
    linkCount: getCleanCalendarLinks(settings && settings.calendarLinks).length,
    copies: copies || [],
    dailyNotes: dailyNotes || {},
    datedThoughts: datedThoughts || []
  };
}

/** Obsidian's Daily notes folder and format ({} when the core plugin is off or unavailable). */
function getDailyNotesSettings(app: any): { folder?: string; format?: string } {
  const plugin = app && app.internalPlugins && app.internalPlugins.getPluginById;
  const options = plugin && app.internalPlugins.getPluginById('daily-notes')?.instance?.options;
  return options && typeof options === 'object' ? { folder: options.folder, format: options.format } : {};
}

function getHostWithCalendar(makeHost: () => any, plugin: any): () => any {
  return () => ({
    ...makeHost(),
    startFolder: getFoldersOf(plugin.settings).startHere,
    calendar: getCalendarHost({
      settings: plugin.settings,
      copies: plugin.calendarCopies,
      dailyNotes: getDailyNotesSettings(plugin.app),
      datedThoughts: plugin.datedThoughts // (the Scratch page's thoughts that name a day: dated-thoughts.ts)
    })
  });
}

if (typeof module !== 'undefined') module.exports = { getCalendarHost, getDailyNotesSettings, getHostWithCalendar };
