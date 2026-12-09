// caps: none
// Shuttle (view-model) helper: the Next event card of Home, from the Apple calendar's events. Same value shape as
// next-meeting-map.ts (label, title, lines, path), so Home draws it with the Next event card it already has; the
// personal zones map shows whichever comes first, an event note or a calendar event.
// A dated thought (Scratch page, S14): thoughts: [{ text, date }] whose date is today are the first lines of the card
// (still three lines at most, "Calendar from" last) and are listed in the value's `thoughts`, so Home can open the
// Scratch page from them. With no event to show, the thought is the card ("Nothing here today"); it then starts last of
// all, so an event note still wins. host.calendar.datedThoughts carries them; no calendar link is needed for that.
// makeNext({ events, now, copy, dailyNotes, thoughts? }) -> the zone value or null
//   events: calendar-ics occurrences ({ title, place, start, end, isAllDay }), any order; from today on is enough
//   copy: null when there is no copy of the calendar yet, else { copiedAt, isOffline } (isOffline: drawn from the last
//     good copy because the calendar could not be reached)
//   dailyNotes: { folder, format } of Obsidian's Daily notes; the card opens the daily note of the event's day
// makeNextFromHost(calendar, now) -> the value from host.calendar (null: no link, no copy, or nothing within 7 days)
// pickFirst(noteNext, noteStartsAt, calendarNext) -> the one that starts first (the event note wins a tie)
// Value: { label, title, lines: string[] (3 at most), events: [{ when, title }] (3 at most), path, isDaily: true,
// startsAt }. Lines: today's dated thoughts, the place, and "Calendar from 9:12 AM" last (drawn from the saved copy).
// Events (rows under the detail text): the events after the title's, in start order across the 7-day look-ahead, timed
// and all-day; when = "2:00 PM" today, "Tomorrow · 8:30 AM" another day, "All day" (with the day when not today).
// makeUpcomingFromHost(calendar, now) -> the same rows from now on, for the card of an event note (it won pickFirst).
// No "missed" words, no counts, no warning marks.
// Test: dev/loom/shuttle/test/maps/calendar-zone-map.test.js
const { getSpokenDate, getClock: getDayClock, showTime } = require('../../../bolts/src/zones/zones.js');
const { getDailyNotePath } = require('../../../bolts/src/daily-note-path/daily-note-path.ts');
const { parseIcs, eventsBetween } = require('../../../bolts/src/calendar-ics/calendar-ics.ts');
const { getLocalDay } = require('../home/scratch-page-text.ts');

const LINE_LIMIT = 3;
const ROW_LIMIT = 3; // a list in a card shows three rows at most
const LOOK_AHEAD_DAYS = 7;
const ALL_DAY_WORD = 'All day';
const QUIET_DAY_WORDS = 'Nothing here today'; // the approved quiet-day line (the same words as home-empty-words.ts)

/** A time as Home shows it everywhere: 12-hour ("2:00 PM"). */
const getClock = (millis: number): string => showTime(getDayClock(millis));

interface CalendarOccurrence {
  title: string;
  place: string;
  start: number;
  end: number;
  isAllDay: boolean;
}
interface DailyNoteSettings {
  folder?: string;
  format?: string;
}
interface CopySummary {
  copiedAt: number;
  isOffline: boolean;
}
interface DatedThought {
  text: string;
  date: string; // the day the thought names, YYYY-MM-DD
}
interface EventRow {
  when: string; // "2:00 PM", "All day", or "Tomorrow · 8:30 AM"
  title: string;
}
interface NextInput {
  events: CalendarOccurrence[];
  now: number;
  copy: CopySummary | null;
  dailyNotes?: DailyNoteSettings;
  thoughts?: DatedThought[];
}
interface NextValue {
  label: string;
  title: string;
  lines: string[];
  events: EventRow[]; // the events after the title's, up to three: drawn as rows under the detail text
  path: string;
  isDaily: true;
  startsAt: number;
  thoughts?: string[]; // the first lines are these thoughts of the Scratch page (they open the Scratch page)
}

/** The start of the local day, `dayOffset` days from the day of `millis` (calendar days, so a clock change is safe). */
function getDayStart(millis: number, dayOffset: number): number {
  const date = new Date(millis);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + dayOffset).getTime();
}

const getStartOrder = (left: CalendarOccurrence, right: CalendarOccurrence): number => left.start - right.start;

/** The event the card is about: today's first one left, else today's all-day one, else the first of the next days. */
function findMainEvent(sorted: CalendarOccurrence[], now: number): CalendarOccurrence | null {
  const dayStart = getDayStart(now, 0);
  const tomorrowStart = getDayStart(now, 1);
  const todays = sorted.filter((event) => event.start < tomorrowStart && event.end > dayStart);
  const left = todays.find((event) => !event.isAllDay && Math.max(event.start, event.end) > now);
  const wholeDay = todays.find((event) => event.isAllDay);
  const until = getDayStart(now, LOOK_AHEAD_DAYS + 1);
  const coming = sorted.find((event) => event.start >= tomorrowStart && event.start < until);
  return left || wholeDay || coming || null;
}

function getLabel(main: CalendarOccurrence, now: number): string {
  const isToday = main.start < getDayStart(now, 1);
  const day = isToday ? '' : `${getSpokenDate(main.start, now)} · `;
  return `Next event · ${day}${main.isAllDay ? ALL_DAY_WORD : getClock(main.start)}`;
}

/** When a row's event happens, in the label's words: the time today ("2:00 PM"), "All day", or the spoken day and then
 * the time or "All day" for another day. An all-day event that began earlier and still runs is today's. */
function getWhen(event: CalendarOccurrence, now: number): string {
  const isToday = event.start < getDayStart(now, 1);
  const time = event.isAllDay ? ALL_DAY_WORD : getClock(event.start);
  return isToday ? time : `${getSpokenDate(event.start, now)} · ${time}`;
}

const getRow = (event: CalendarOccurrence, now: number): EventRow => ({
  when: getWhen(event, now),
  title: event.title
});

/** The events still to come after the main one, in start order across the whole look-ahead: an event that is over is
 * not one, three rows at most (a list in a card shows three rows at most). */
function getFollowing(sorted: CalendarOccurrence[], main: CalendarOccurrence, now: number): EventRow[] {
  const until = getDayStart(now, LOOK_AHEAD_DAYS + 1);
  return sorted
    .filter((event) => event !== main && event.start < until && Math.max(event.start, event.end) > now)
    .slice(0, ROW_LIMIT)
    .map((event) => getRow(event, now));
}

/** The calendar events that start at or after `now`, in start order, three rows at most (the rows under an event
 * note, which is the card then). */
function makeUpcoming({ events, now }: { events: CalendarOccurrence[]; now: number }): EventRow[] {
  const until = getDayStart(now, LOOK_AHEAD_DAYS + 1);
  const sorted = events.slice().sort(getStartOrder);
  return sorted
    .filter((event) => event.start >= now && event.start < until)
    .slice(0, ROW_LIMIT)
    .map((event) => getRow(event, now));
}

/** The lines of the card, three at most: the thoughts that name today first, then the place; the "Calendar from" stamp
 * keeps the last line. The later events are rows (`events`), not lines. Returns the lines and the thoughts shown. */
function getLines(place: string, stamp: string | null, thoughts: string[]): { lines: string[]; shown: string[] } {
  const room = stamp ? LINE_LIMIT - 1 : LINE_LIMIT;
  const shown = thoughts.slice(0, room);
  const all = [...shown, ...(place ? [place] : [])].slice(0, room);
  return { lines: stamp ? [...all, stamp] : all, shown };
}

/** The words of today's dated thoughts (the thoughts that name today), in the page's order. */
function getTodaysThoughts(thoughts: DatedThought[] | undefined, now: number): string[] {
  const today = getLocalDay(new Date(now));
  return (thoughts || []).filter((thought) => thought && thought.date === today).map((thought) => thought.text);
}

/** The card for a day with a dated thought and no event to show: the thought is the card. It starts last of all, so it
 * never takes the place of an event note. */
function makeThoughtOnly(thoughts: string[], now: number, dailyNotes: DailyNoteSettings | undefined): NextValue {
  const { lines, shown } = getLines('', null, thoughts);
  return {
    label: 'Next event · Today',
    title: QUIET_DAY_WORDS,
    lines,
    events: [],
    path: getDailyNotePath(getDayStart(now, 0), dailyNotes),
    isDaily: true,
    startsAt: Number.MAX_SAFE_INTEGER,
    thoughts: shown
  };
}

function makeNext({ events, now, copy, dailyNotes, thoughts }: NextInput): NextValue | null {
  const todays = getTodaysThoughts(thoughts, now);
  const sorted = events.slice().sort(getStartOrder);
  const main = copy ? findMainEvent(sorted, now) : null;
  if (!copy || !main) return todays.length ? makeThoughtOnly(todays, now, dailyNotes) : null;
  const stamp = copy.isOffline ? `Calendar from ${getClock(copy.copiedAt)}` : null;
  const { lines, shown } = getLines(main.place, stamp, todays);
  return {
    label: getLabel(main, now),
    title: main.title,
    lines,
    events: getFollowing(sorted, main, now),
    path: getDailyNotePath(Math.max(main.start, getDayStart(now, 0)), dailyNotes),
    isDaily: true,
    startsAt: main.start,
    ...(shown.length ? { thoughts: shown } : {})
  };
}

interface CalendarCopy {
  text: string;
  copiedAt: number;
  isOffline: boolean;
}
interface CalendarHost {
  linkCount?: number;
  copies?: CalendarCopy[];
  dailyNotes?: DailyNoteSettings;
  datedThoughts?: DatedThought[]; // the Scratch page's thoughts that name a day (dated-thoughts.ts)
}

/** One summary of the copies: none yet, or the oldest time of an offline copy (the one to trust least). */
function getCopySummary(copies: CalendarCopy[]): CopySummary | null {
  if (!copies.length) return null;
  const offline = copies.filter((copy) => copy.isOffline);
  return {
    copiedAt: Math.min(...(offline.length ? offline : copies).map((copy) => copy.copiedAt)),
    isOffline: offline.length > 0
  };
}

/** The card value from what the host holds: null when no link is saved, else made from the last good copies. */
function makeNextFromHost(calendar: CalendarHost | undefined, now: number): NextValue | null {
  if (!calendar) return null;
  const { dailyNotes, datedThoughts: thoughts } = calendar;
  // (no link saved: the events are none, but a thought that names today still makes the card)
  if (!calendar.linkCount) return makeNext({ events: [], now, copy: null, dailyNotes, thoughts });
  const copies = calendar.copies || [];
  return makeNext({ events: getHostEvents(copies, now), now, copy: getCopySummary(copies), dailyNotes, thoughts });
}

/** The calendar events of the look-ahead from every saved copy. */
function getHostEvents(copies: CalendarCopy[], now: number): CalendarOccurrence[] {
  const until = getDayStart(now, LOOK_AHEAD_DAYS + 1);
  return copies.flatMap((copy) => eventsBetween(parseIcs(copy.text), getDayStart(now, 0), until));
}

/** The rows under an event note's card: the calendar's events from now on (none: no link, no copy, nothing coming). */
function makeUpcomingFromHost(calendar: CalendarHost | undefined, now: number): EventRow[] {
  if (!calendar || !calendar.linkCount) return [];
  return makeUpcoming({ events: getHostEvents(calendar.copies || [], now), now });
}

/** The card that starts first. The event note wins a tie, and when the calendar has nothing the note stands alone. */
function pickFirst<Note>(
  noteNext: Note | null,
  noteStartsAt: number,
  calendarNext: NextValue | null
): Note | NextValue | null {
  if (!calendarNext) return noteNext;
  if (!noteNext) return calendarNext;
  return calendarNext.startsAt < noteStartsAt ? calendarNext : noteNext;
}

const loomCalendarZone = { makeNext, makeNextFromHost, makeUpcoming, makeUpcomingFromHost, pickFirst };

if (typeof module !== 'undefined') module.exports = { loomCalendarZone };
