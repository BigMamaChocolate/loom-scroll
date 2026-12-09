// caps: none
// Bolts (model): the repeat rule (RRULE) of an .ics event. DAILY, WEEKLY with BYDAY, MONTHLY and YEARLY, with
// INTERVAL, COUNT and UNTIL. Other rules (BYMONTHDAY, BYSETPOS, HOURLY...) are not read: such an event shows its
// first start only.
// readRepeat(value, zone) -> rule or null. listSeriesStarts(series, limit) -> start instants below `limit`, in order.
// Test: dev/loom/bolts/test/calendar-ics/ics-repeat.test.js
const {
  MONTHS_PER_YEAR,
  toUtcInstant,
  toWall,
  toInstant,
  readStamp,
  addLocalDays,
  addWallDays,
  countMonthDays
} = require('./ics-clock.ts');

const DAYS_PER_WEEK = 7;
const MONDAY_SHIFT = 6;
const MAX_PERIODS = 50000;
const WEEKDAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const REPEAT_FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];

interface Repeat {
  freq: string;
  interval: number;
  count: number;
  until: number;
  weekdays: number[];
}
interface Series {
  start: number;
  zone: string;
  repeat: Repeat | null;
}
type Wall = ReturnType<typeof toWall>;

/** UNTIL as an instant: a date means through the end of that day; a time with no Z is read in the event's zone. */
function getUntil(value: string, zone: string): number {
  const stamp = readStamp(value, zone);
  if (!stamp) return Infinity;
  return stamp.isAllDay ? addLocalDays(stamp.instant, 1) - 1 : stamp.instant;
}

function readWeekdays(value: string | undefined): number[] {
  const codes = (value ?? '').split(',').filter(Boolean);
  return codes
    .map((code) => WEEKDAY_CODES.indexOf(code.replace(/^[+-]?\d+/, '').toUpperCase()))
    .filter((day) => day >= 0);
}

/** @param value the RRULE text, e.g. "FREQ=WEEKLY;BYDAY=MO,WE" */
function readRepeat(value: string, zone: string): Repeat | null {
  const rule: Record<string, string> = Object.fromEntries(value.split(';').map((part) => part.split('=')));
  const freq = (rule.FREQ ?? '').toUpperCase();
  if (!REPEAT_FREQUENCIES.includes(freq)) return null;
  return {
    freq,
    interval: Math.max(1, Number(rule.INTERVAL) || 1),
    count: Number(rule.COUNT) || 0,
    until: rule.UNTIL ? getUntil(rule.UNTIL, zone) : Infinity,
    weekdays: readWeekdays(rule.BYDAY)
  };
}

function listWeekDays(repeat: Repeat, base: Wall, index: number): Wall[] {
  const baseWeekday = new Date(Date.UTC(base.year, base.month, base.day)).getUTCDay();
  const weekdays = repeat.weekdays.length > 0 ? repeat.weekdays : [baseWeekday];
  const sinceMonday = (baseWeekday + MONDAY_SHIFT) % DAYS_PER_WEEK;
  const monday = addWallDays(base, index * repeat.interval * DAYS_PER_WEEK - sinceMonday);
  const days = weekdays.map((weekday) => addWallDays(monday, (weekday + MONDAY_SHIFT) % DAYS_PER_WEEK));
  const notBefore = toUtcInstant(base);
  return days
    .filter((day) => toUtcInstant(day) >= notBefore)
    .sort((first, second) => toUtcInstant(first) - toUtcInstant(second));
}

function listMonthDay(repeat: Repeat, base: Wall, index: number): Wall[] {
  const monthsAhead = base.month + index * repeat.interval;
  const year = base.year + Math.floor(monthsAhead / MONTHS_PER_YEAR);
  const month = monthsAhead % MONTHS_PER_YEAR;
  return base.day <= countMonthDays(year, month) ? [{ ...base, year, month }] : [];
}

function listYearDay(repeat: Repeat, base: Wall, index: number): Wall[] {
  const year = base.year + index * repeat.interval;
  return base.day <= countMonthDays(year, base.month) ? [{ ...base, year }] : [];
}

/** The days (with the start's clock time) that one period of the rule produces; may be none. */
function listPeriodDays(repeat: Repeat, base: Wall, index: number): Wall[] {
  if (repeat.freq === 'DAILY') return [addWallDays(base, index * repeat.interval)];
  if (repeat.freq === 'WEEKLY') return listWeekDays(repeat, base, index);
  if (repeat.freq === 'MONTHLY') return listMonthDay(repeat, base, index);
  return listYearDay(repeat, base, index);
}

/** Start instants of a series, in order, below `limit`. COUNT counts excluded dates too. */
function listSeriesStarts(series: Series, limit: number): number[] {
  const { repeat } = series;
  if (!repeat) return [series.start];
  const base = toWall(series.start, series.zone);
  const starts: number[] = [];
  let produced = 0;
  for (let index = 0; index < MAX_PERIODS; index++) {
    for (const day of listPeriodDays(repeat, base, index)) {
      const start = toInstant(day, series.zone);
      const isDone = start > repeat.until || (repeat.count > 0 && produced >= repeat.count);
      if (isDone || start >= limit) return starts;
      produced++;
      starts.push(start);
    }
  }
  return starts;
}

if (typeof module !== 'undefined') module.exports = { readRepeat, listSeriesStarts };
