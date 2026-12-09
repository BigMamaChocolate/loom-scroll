// caps: none
// Bolts (model): clocks for the .ics reader. An instant is milliseconds since 1970; a wall is what a clock shows
// (year, month 0-11, day, hour, minute, second). A zone is 'UTC', '' (the viewer's own clock) or an IANA name.
// Test: dev/loom/bolts/test/calendar-ics/ics-clock.test.js

const UTC_ZONE = 'UTC';
const LOCAL_ZONE = '';
const MONTHS_PER_YEAR = 12;

interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function getFormatter(zone: string): Intl.DateTimeFormat {
  const known = formatters.get(zone);
  if (known) return known;
  const made = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23'
  });
  formatters.set(zone, made);
  return made;
}

/** @returns whether the runtime knows this IANA zone name */
function isKnownZone(zone: string): boolean {
  try {
    getFormatter(zone);
    return true;
  } catch {
    return false;
  }
}

function toUtcInstant(wall: Wall): number {
  return Date.UTC(wall.year, wall.month, wall.day, wall.hour, wall.minute, wall.second);
}

function getZonedWall(instant: number, zone: string): Wall {
  const parts = getFormatter(zone).formatToParts(new Date(instant));
  const getField = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
  return {
    year: getField('year'),
    month: getField('month') - 1,
    day: getField('day'),
    hour: getField('hour'),
    minute: getField('minute'),
    second: getField('second')
  };
}

/** The wall clock in `zone` at the instant. */
function toWall(instant: number, zone: string): Wall {
  if (zone !== UTC_ZONE && zone !== LOCAL_ZONE) return getZonedWall(instant, zone);
  const date = new Date(instant);
  const isUtc = zone === UTC_ZONE;
  return {
    year: isUtc ? date.getUTCFullYear() : date.getFullYear(),
    month: isUtc ? date.getUTCMonth() : date.getMonth(),
    day: isUtc ? date.getUTCDate() : date.getDate(),
    hour: isUtc ? date.getUTCHours() : date.getHours(),
    minute: isUtc ? date.getUTCMinutes() : date.getMinutes(),
    second: isUtc ? date.getUTCSeconds() : date.getSeconds()
  };
}

/** The instant at which the clock in `zone` shows `wall` (a time that happens twice takes the first). */
function toInstant(wall: Wall, zone: string): number {
  if (zone === UTC_ZONE) return toUtcInstant(wall);
  if (zone === LOCAL_ZONE) {
    return new Date(wall.year, wall.month, wall.day, wall.hour, wall.minute, wall.second).getTime();
  }
  const guess = toUtcInstant(wall);
  const firstTry = guess - (toUtcInstant(getZonedWall(guess, zone)) - guess);
  return guess - (toUtcInstant(getZonedWall(firstTry, zone)) - firstTry);
}

const STAMP_PATTERN = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/;

interface Stamp {
  instant: number;
  isAllDay: boolean;
  zone: string;
}

/**
 * Read an .ics date or date-time ("20261102", "20261102T090000", "20261102T090000Z"). A trailing Z means UTC; a time
 * with no Z is read in `zone`; a date alone (or `isDate`) is an all-day start on the viewer's clock.
 */
function readStamp(text: string, zone: string, isDate = false): Stamp | null {
  const match = STAMP_PATTERN.exec(text.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute, second, utcMark] = match;
  const isAllDay = isDate || hour === undefined;
  const stampZone = isAllDay ? LOCAL_ZONE : utcMark === 'Z' ? UTC_ZONE : zone;
  const wall = {
    year: Number(year),
    month: Number(month) - 1,
    day: Number(day),
    hour: Number(hour ?? 0),
    minute: Number(minute ?? 0),
    second: Number(second ?? 0)
  };
  return { instant: toInstant(wall, stampZone), isAllDay, zone: stampZone };
}

/** Calendar days on the viewer's clock (a day is not always 24 hours). */
function addLocalDays(instant: number, days: number): number {
  const date = new Date(instant);
  date.setDate(date.getDate() + days);
  return date.getTime();
}

/** A wall `days` calendar days later; the clock time stays. */
function addWallDays(wall: Wall, days: number): Wall {
  const moved = new Date(Date.UTC(wall.year, wall.month, wall.day + days));
  return { ...wall, year: moved.getUTCFullYear(), month: moved.getUTCMonth(), day: moved.getUTCDate() };
}

function countMonthDays(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

if (typeof module !== 'undefined') {
  module.exports = {
    UTC_ZONE,
    LOCAL_ZONE,
    MONTHS_PER_YEAR,
    isKnownZone,
    toUtcInstant,
    toWall,
    toInstant,
    readStamp,
    addLocalDays,
    addWallDays,
    countMonthDays
  };
}
