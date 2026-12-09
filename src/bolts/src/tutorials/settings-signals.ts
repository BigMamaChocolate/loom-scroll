// caps: none
// Bolts (tutorials): what a saved setting means for the tutorials. The facts are the number of calendar links and of
// Pinterest boards in the settings; a signal is named when a count goes up (a calendar connected, a board added).
//   getSettingsFacts(settings)          -> { calendars, boards }
//   getSettingsSignals(before, after)   -> signal names (tutorial-list.ts SIGNALS)
// Pure. Tested in Node: test/tutorials/settings-signals.test.js.
const { SIGNALS } = require('./tutorial-list.ts');

type SettingsFacts = { calendars: number; boards: number };

const getListLength = (value: unknown): number => (Array.isArray(value) ? value.length : 0);

function getSettingsFacts(settings: Record<string, unknown> | null | undefined): SettingsFacts {
  return { calendars: getListLength(settings?.calendarLinks), boards: getListLength(settings?.artBoards) };
}

function getSettingsSignals(before: SettingsFacts, after: SettingsFacts): string[] {
  const signals: string[] = [];
  if (after.calendars > before.calendars) signals.push(SIGNALS.calendarConnected);
  if (after.boards > before.boards) signals.push(SIGNALS.pinterestBoardAdded);
  return signals;
}

if (typeof module !== 'undefined') module.exports = { getSettingsFacts, getSettingsSignals };
