// caps: none
// The saved Apple calendar links (settings key calendarLinks): a list with one entry per calendar, { link, name }. The
// link is a secret, so nothing here logs or shows it. `name` is room for a label later (empty for now).
// getCleanCalendarLinks(raw) -> the list with junk entries dropped; nothing saved is an empty list.
// Test: dev/loom/shuttle/test/look/calendar-links-setting.test.js

interface CalendarLinkEntry {
  link: string;
  name: string;
}

function getCleanEntry(raw: unknown): CalendarLinkEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const link = typeof record.link === 'string' ? record.link.trim() : '';
  if (!link) return null;
  return { link, name: typeof record.name === 'string' ? record.name.trim() : '' };
}

function getCleanCalendarLinks(raw: unknown): CalendarLinkEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(getCleanEntry).filter((entry): entry is CalendarLinkEntry => entry !== null);
}

if (typeof module !== 'undefined') module.exports = { getCleanCalendarLinks };
