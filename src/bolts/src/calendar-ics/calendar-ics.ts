// caps: none
// Bolts (model): read a calendar file (.ics text) into plain events, and list the ones in a time window. No network, no
// Obsidian. A small subset on purpose (no library): VEVENT, DTSTART/DTEND (TZID, UTC, all-day), RRULE (see
// ics-repeat.ts), EXDATE, RECURRENCE-ID overrides, STATUS:CANCELLED.
// parseIcs(text) -> events (one per series). eventsBetween(events, windowStart, windowEnd) -> the instances that
// overlap [windowStart, windowEnd), sorted by start. Times are milliseconds. A time with no zone is the viewer's own
// clock; all-day events run from local midnight to local midnight (isAllDay).
// Test: dev/loom/bolts/test/calendar-ics/calendar-ics.test.js
const { LOCAL_ZONE, isKnownZone, readStamp, addLocalDays } = require('./ics-clock.ts');
const { readRepeat, listSeriesStarts } = require('./ics-repeat.ts');

const MS_PER_DAY = 86400000;
const UNTITLED = '(no title)';

interface Prop {
  params: Record<string, string>;
  value: string;
}
type Props = Record<string, Prop[]>;
type Repeat = ReturnType<typeof readRepeat>;
interface Stamp {
  instant: number;
  isAllDay: boolean;
  zone: string;
}
interface Moved {
  original: number;
  start: number;
  end: number;
  title: string;
  place: string;
}
interface CalendarEvent {
  uid: string;
  title: string;
  place: string;
  start: number;
  end: number;
  isAllDay: boolean;
  zone: string;
  repeat: Repeat;
  skipped: number[];
  moved: Moved[];
}
interface Draft {
  event: CalendarEvent;
  recurrenceId: number | null;
  isCancelled: boolean;
  hasEnd: boolean;
}
interface Occurrence {
  uid: string;
  title: string;
  place: string;
  start: number;
  end: number;
  isAllDay: boolean;
}

// --- reading lines and values

function unfoldLines(text: string): string[] {
  return text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
}

function findValueColon(line: string): number {
  let isQuoted = false;
  for (let position = 0; position < line.length; position++) {
    if (line[position] === '"') isQuoted = !isQuoted;
    else if (line[position] === ':' && !isQuoted) return position;
  }
  return -1;
}

function readParams(parts: string[]): Record<string, string> {
  const params: Record<string, string> = {};
  for (const part of parts) {
    const equals = part.indexOf('=');
    if (equals > 0) params[part.slice(0, equals).toUpperCase()] = part.slice(equals + 1).replace(/^"|"$/g, '');
  }
  return params;
}

function readLine(line: string): { name: string; prop: Prop } | null {
  const colon = findValueColon(line);
  if (colon < 0) return null;
  const [name, ...paramParts] = line.slice(0, colon).split(';');
  return { name: name.toUpperCase(), prop: { params: readParams(paramParts), value: line.slice(colon + 1) } };
}

function toPlainText(value: string): string {
  return value.replace(/\\([nN,;\\])/g, (_whole, letter: string) => (letter === 'n' || letter === 'N' ? ' ' : letter));
}

/** A DTSTART-like property as a stamp; a TZID this runtime does not know is read as the viewer's clock. */
function readTime(prop: Prop): Stamp | null {
  const tzid = prop.params.TZID;
  const zone = tzid && isKnownZone(tzid) ? tzid : LOCAL_ZONE;
  return readStamp(prop.value, zone, prop.params.VALUE === 'DATE');
}

function getFirst(props: Props, name: string): Prop | undefined {
  return props[name]?.[0];
}

function readText(props: Props, name: string): string {
  const prop = getFirst(props, name);
  return prop ? toPlainText(prop.value).trim() : '';
}

function readEnd(props: Props, start: Stamp): number | null {
  const endProp = getFirst(props, 'DTEND');
  const end = endProp ? readTime(endProp) : null;
  if (end) return end.instant;
  return start.isAllDay ? addLocalDays(start.instant, 1) : null;
}

function readSkipped(props: Props): number[] {
  const skipped: number[] = [];
  for (const prop of props.EXDATE ?? []) {
    for (const value of prop.value.split(',')) {
      const time = readTime({ params: prop.params, value });
      if (time) skipped.push(time.instant);
    }
  }
  return skipped;
}

// --- events

function readDraft(props: Props, index: number): Draft | null {
  const startProp = getFirst(props, 'DTSTART');
  const recurrenceProp = getFirst(props, 'RECURRENCE-ID');
  const recurrence = recurrenceProp ? readTime(recurrenceProp) : null;
  const start = (startProp ? readTime(startProp) : null) ?? recurrence;
  if (!start) return null;
  const end = readEnd(props, start);
  const rule = getFirst(props, 'RRULE');
  const event: CalendarEvent = {
    uid: readText(props, 'UID') || `no-uid-${index}`,
    title: readText(props, 'SUMMARY') || UNTITLED,
    place: readText(props, 'LOCATION'),
    start: start.instant,
    end: end ?? start.instant,
    isAllDay: start.isAllDay,
    zone: start.zone,
    repeat: rule ? readRepeat(rule.value, start.zone) : null,
    skipped: readSkipped(props),
    moved: []
  };
  const isCancelled = readText(props, 'STATUS').toUpperCase() === 'CANCELLED';
  return { event, recurrenceId: recurrence ? recurrence.instant : null, isCancelled, hasEnd: end !== null };
}

/** The property lists of the top-level VEVENTs; anything nested in one (an alarm) is left out. */
function listEventProps(lines: string[]): Props[] {
  const found: Props[] = [];
  let current: Props | null = null;
  let nested = 0;
  for (const line of lines) {
    const read = readLine(line);
    if (!read) continue;
    const { name, prop } = read;
    const isBegin = name === 'BEGIN';
    if (current === null) {
      if (isBegin && prop.value.toUpperCase() === 'VEVENT') current = {};
    } else if (isBegin) {
      nested++;
    } else if (name === 'END' && nested > 0) {
      nested--;
    } else if (name === 'END') {
      found.push(current);
      current = null;
    } else if (nested === 0) {
      (current[name] ??= []).push(prop);
    }
  }
  return found;
}

function attachOverride(masters: CalendarEvent[], draft: Draft, recurrenceId: number): void {
  const master = masters.find((candidate) => candidate.uid === draft.event.uid);
  if (!master) {
    if (!draft.isCancelled) masters.push(draft.event);
    return;
  }
  if (draft.isCancelled) {
    master.skipped.push(recurrenceId);
    return;
  }
  const { event } = draft;
  const end = draft.hasEnd ? event.end : event.start + (master.end - master.start);
  const title = event.title === UNTITLED ? master.title : event.title;
  master.moved.push({ original: recurrenceId, start: event.start, end, title, place: event.place || master.place });
}

/** Read .ics text into events (one per series, with its moved and skipped instances). Cancelled series are left out. */
function parseIcs(text: string): CalendarEvent[] {
  const drafts: Draft[] = [];
  listEventProps(unfoldLines(String(text))).forEach((props, index) => {
    const draft = readDraft(props, index);
    if (draft) drafts.push(draft);
  });
  const isSeriesHead = (draft: Draft): boolean => draft.recurrenceId === null;
  const dropped = new Set(
    drafts.filter((draft) => isSeriesHead(draft) && draft.isCancelled).map((draft) => draft.event.uid)
  );
  const masters = drafts.filter((draft) => isSeriesHead(draft) && !draft.isCancelled).map((draft) => draft.event);
  for (const draft of drafts) {
    if (draft.recurrenceId !== null && !dropped.has(draft.event.uid))
      attachOverride(masters, draft, draft.recurrenceId);
  }
  return masters;
}

// --- a window of time

function makeOccurrence(event: CalendarEvent, start: number): Occurrence {
  const span = Math.max(1, Math.round((event.end - event.start) / MS_PER_DAY));
  const end = event.isAllDay ? addLocalDays(start, span) : start + (event.end - event.start);
  return { uid: event.uid, title: event.title, place: event.place, start, end, isAllDay: event.isAllDay };
}

function listOccurrences(event: CalendarEvent, windowStart: number, windowEnd: number): Occurrence[] {
  const replaced = new Set([...event.skipped, ...event.moved.map((moved) => moved.original)]);
  const regular = listSeriesStarts(event, windowEnd)
    .filter((start: number) => !replaced.has(start))
    .map((start: number) => makeOccurrence(event, start));
  const moved = event.moved.map((one) => ({
    uid: event.uid,
    title: one.title,
    place: one.place,
    start: one.start,
    end: one.end,
    isAllDay: event.isAllDay
  }));
  const isInWindow = (one: Occurrence): boolean =>
    one.start < windowEnd && (one.end > windowStart || one.start >= windowStart);
  return [...regular, ...moved].filter(isInWindow);
}

function compareOccurrences(left: Occurrence, right: Occurrence): number {
  return left.start - right.start || Number(right.isAllDay) - Number(left.isAllDay);
}

/** The instances that overlap [windowStart, windowEnd), sorted by start (all-day first on a tie). */
// eslint-disable-next-line local/function-verb-name -- the name the plan and callers use
function eventsBetween(events: CalendarEvent[], windowStart: number, windowEnd: number): Occurrence[] {
  const found: Occurrence[] = [];
  for (const event of events) found.push(...listOccurrences(event, windowStart, windowEnd));
  return found.sort(compareOccurrences);
}

if (typeof module !== 'undefined') module.exports = { parseIcs, eventsBetween };
