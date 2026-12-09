// caps: none
// Shuttle (view-model): editing the saved Apple calendar links (settings key calendarLinks) from Settings > Sources.
// Pure: each function takes the list and gives back a new one with a plain message ('' when all is well); nothing is
// saved here. The link is a secret: no message or title holds it.
// getLinksWithAdded(links, typed) / getLinksWithReplaced(links, index, typed) -> { links, message }
// getLinksWithout(links, index) -> links; getCalendarTitle(entry, index); getCalendarsText(links)
// Test: dev/loom/shuttle/test/look/calendar-links-edit.test.js
const { checkCalendarLink } = require('../../../bolts/src/calendar-feed/feed-link.ts');

const MAX_CALENDARS = 5;
const TOO_MANY_MESSAGE = 'That is as many calendars as Loom keeps. Remove one first.';

interface CalendarLinkEntry {
  link: string;
  name: string;
}
interface Edit {
  links: CalendarLinkEntry[];
  message: string;
}

/** The typed link when Apple's host accepts it, else the calm reason (never the link). */
function checkTyped(typed: string): { link: string; message: string } {
  const link = String(typed || '').trim();
  const verdict = checkCalendarLink(link);
  return { link, message: verdict.isOk ? '' : verdict.message || '' };
}

function getLinksWithAdded(links: CalendarLinkEntry[], typed: string): Edit {
  if (links.length >= MAX_CALENDARS) return { links, message: TOO_MANY_MESSAGE };
  const checked = checkTyped(typed);
  if (checked.message) return { links, message: checked.message };
  return { links: [...links, { link: checked.link, name: '' }], message: '' };
}

function getLinksWithReplaced(links: CalendarLinkEntry[], index: number, typed: string): Edit {
  const checked = checkTyped(typed);
  if (checked.message || !links[index]) return { links, message: checked.message };
  const swap = (entry: CalendarLinkEntry, position: number) =>
    position === index ? { ...entry, link: checked.link } : entry;
  return { links: links.map(swap), message: '' };
}

function getLinksWithout(links: CalendarLinkEntry[], index: number): CalendarLinkEntry[] {
  return links.filter((entry, position) => position !== index);
}

function getCalendarTitle(entry: CalendarLinkEntry, index: number): string {
  return entry.name || `Calendar ${index + 1}`;
}

/** "1 calendar", "2 calendars", or '' for none: the value of the Apple Calendar row. */
function getCalendarsText(links: CalendarLinkEntry[]): string {
  if (!links.length) return '';
  return `${links.length} ${links.length === 1 ? 'calendar' : 'calendars'}`;
}

if (typeof module !== 'undefined')
  module.exports = {
    MAX_CALENDARS,
    getLinksWithAdded,
    getLinksWithReplaced,
    getLinksWithout,
    getCalendarTitle,
    getCalendarsText
  };
