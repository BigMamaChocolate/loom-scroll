// caps: none
// Scratch day finder: finds a day or date in a thought and gives its ISO date, counted from the day the thought was
// written. English only. Words: today, tonight, tomorrow, weekday names (also Mon/Tue/Wed/Thu/Fri/Sat/Sun when
// capitalised), "next Friday". Dates: "3 Dec", "Dec 3", "3rd December 2025", "2026-12-03", "the 28th".
// Rules: a bare weekday is the first one on or after the written day (the same day counts as that day); "next
// Friday" is the first one strictly after it. A date with no year, and "the 28th", is the next such day on or after
// the written day (a passed one rolls to next year / next month). Explicit dates beat words; the earliest wins.
// Plain numbers ("the 40"), May/March as names or verbs, "sat down" and times ("3:41") are not days. The match range
// lets the view mark the words. Pure (tested in Node: test/scratch-page/find-day-in-text.test.js).
const { addDays, makeIsoDay } = require('./add-days.js');
const { getDateParts } = require('./iso-date.js');

/** @typedef {{ start: number, end: number, text: string }} DayMatch */
/** @typedef {{ date: string, match: DayMatch }} DayFound */
/** @typedef {{ date: string|null, text: string }} Reading what one pattern hit means: the date and the words */

const DAYS_IN_WEEK = 7;
const MONTHS_IN_YEAR = 12;
const MAX_MONTHS_AHEAD = 13;
const MAX_YEARS_AHEAD = 8;
const ISO_LENGTH = 10;
const PREFIX_LENGTH = 3;
const RANK_DATE = 0;
const RANK_WORD = 1;

const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WEEKDAY_ABBREVIATIONS = { Sun: 0, Mon: 1, Tue: 2, Tues: 2, Wed: 3, Thu: 4, Thur: 4, Thurs: 4, Fri: 5, Sat: 6 };
const MONTH_PREFIXES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const NEEDS_CAPITAL = new Set(['mar', 'may']);

const MONTH_SOURCE = [
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?',
  'sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
].join('|');
const MONTH_END = '\\.?(?![a-z])';
const ORDINAL_END = '(?:st|nd|rd|th)';
const YEAR_PART = '(?:,?\\s+(\\d{4})(?!\\d))?';

const ISO_PATTERN = /(^|[^\d-])(\d{4})-(\d{2})-(\d{2})(?!\d)/g;
const DAY_MONTH_PATTERN = new RegExp(
  `(^|[^\\d:])(\\d{1,2})${ORDINAL_END}?\\s+(?:of\\s+)?(${MONTH_SOURCE})${MONTH_END}${YEAR_PART}`,
  'gi'
);
const MONTH_DAY_PATTERN = new RegExp(
  `(^|[^a-z])(${MONTH_SOURCE})\\.?\\s+(\\d{1,2})${ORDINAL_END}?(?![\\d:])${YEAR_PART}`,
  'gi'
);
const THE_ORDINAL_PATTERN = new RegExp(
  `(^|[^a-z])(the\\s+(\\d{1,2})${ORDINAL_END})(?![a-z])(?!\\s+(?:of\\s+)?${MONTH_SOURCE}${MONTH_END})`,
  'gi'
);
const RELATIVE_PATTERN = /(^|[^a-z])(today|tonight|tomorrow)(?![a-z])/gi;
const WEEKDAY_PATTERN = new RegExp(`(^|[^a-z])((?:next\\s+)?(${WEEKDAY_NAMES.join('|')}))(?![a-z])`, 'gi');
const ABBREVIATION_PATTERN = /(^|[^A-Za-z])((?:next\s+)?(Sun|Mon|Tues?|Wed|Thu(?:rs?)?|Fri|Sat))(?![A-Za-z])/g;

/** @param {string} word a month word as typed @returns {number|null} month 1-12, or null when it is not used as a
 * month (May and March need a capital letter: lower case is the verb) */
function getMonthNumber(word) {
  const prefix = word.slice(0, PREFIX_LENGTH).toLowerCase();
  if (NEEDS_CAPITAL.has(prefix) && word[0] !== word[0].toUpperCase()) return null;
  return MONTH_PREFIXES.indexOf(prefix) + 1;
}

/** @param {number} month @param {number} day @param {string} written ISO day
 * @returns {string|null} the first month/day on or after the written day, in the written year or a later one */
function resolveMonthDay(month, day, written) {
  const { year } = getDateParts(written);
  for (let step = 0; step < MAX_YEARS_AHEAD; step++) {
    const iso = makeIsoDay(year + step, month, day);
    if (iso && iso >= written) return iso;
  }
  return null;
}

/** @param {number} day @param {string} written ISO day @returns {string|null} that day of the written month, or of the
 * first later month that has it, once it is not before the written day */
function resolveDayOfMonth(day, written) {
  const { year, month } = getDateParts(written);
  for (let step = 0; step < MAX_MONTHS_AHEAD; step++) {
    const index = month - 1 + step;
    const iso = makeIsoDay(year + Math.floor(index / MONTHS_IN_YEAR), (index % MONTHS_IN_YEAR) + 1, day);
    if (iso && iso >= written) return iso;
  }
  return null;
}

/** @param {number} weekday 0 = Sunday @param {boolean} isNext @param {string} written ISO day
 * @returns {string} the first such weekday on or after the written day (strictly after when isNext) */
function resolveWeekday(weekday, isNext, written) {
  let ahead = (weekday - getDateParts(written).weekday + DAYS_IN_WEEK) % DAYS_IN_WEEK;
  if (isNext && ahead === 0) ahead = DAYS_IN_WEEK;
  return addDays(written, ahead);
}

/** @param {string|undefined} yearText @param {{ month: number, day: number }} monthDay @param {string} written
 * @returns {string|null} the ISO day for a month and day with an optional year */
function resolveDate(yearText, monthDay, written) {
  const { month, day } = monthDay;
  return yearText ? makeIsoDay(Number(yearText), month, day) : resolveMonthDay(month, day, written);
}

/** @param {RegExpMatchArray} found @returns {string} the whole hit without its leading guard character */
function getWholeWords(found) {
  return found[0].slice(found[1].length).replace(/\.$/, '');
}

/** @typedef {(found: RegExpMatchArray, written: string) => Reading|null} Reader */
/** @type {Array<{ rank: number, pattern: RegExp, read: Reader }>} */
const FINDERS = [
  {
    rank: RANK_DATE,
    pattern: ISO_PATTERN,
    read: (found) => ({
      date: makeIsoDay(Number(found[2]), Number(found[3]), Number(found[4])),
      text: getWholeWords(found)
    })
  },
  {
    rank: RANK_DATE,
    pattern: DAY_MONTH_PATTERN,
    read: (found, written) => {
      const month = getMonthNumber(found[3]);
      if (!month) return null;
      return { date: resolveDate(found[4], { month, day: Number(found[2]) }, written), text: getWholeWords(found) };
    }
  },
  {
    rank: RANK_DATE,
    pattern: MONTH_DAY_PATTERN,
    read: (found, written) => {
      const month = getMonthNumber(found[2]);
      if (!month) return null;
      return { date: resolveDate(found[4], { month, day: Number(found[3]) }, written), text: getWholeWords(found) };
    }
  },
  {
    rank: RANK_DATE,
    pattern: THE_ORDINAL_PATTERN,
    read: (found, written) => ({ date: resolveDayOfMonth(Number(found[3]), written), text: found[2] })
  },
  {
    rank: RANK_WORD,
    pattern: RELATIVE_PATTERN,
    read: (found, written) => ({
      date: addDays(written, found[2].toLowerCase() === 'tomorrow' ? 1 : 0),
      text: found[2]
    })
  },
  {
    rank: RANK_WORD,
    pattern: WEEKDAY_PATTERN,
    read: (found, written) => ({
      date: resolveWeekday(WEEKDAY_NAMES.indexOf(found[3].toLowerCase()), /^next/i.test(found[2]), written),
      text: found[2]
    })
  },
  {
    rank: RANK_WORD,
    pattern: ABBREVIATION_PATTERN,
    read: (found, written) => ({
      date: resolveWeekday(WEEKDAY_ABBREVIATIONS[found[3]], /^next/i.test(found[2]), written),
      text: found[2]
    })
  }
];

/** @param {string} text @param {typeof FINDERS[number]} finder @param {string} written ISO day
 * @returns {Array<DayFound & { rank: number }>} the usable hits of one pattern */
function collect(text, finder, written) {
  const hits = [];
  for (const found of text.matchAll(finder.pattern)) {
    const reading = finder.read(found, written);
    if (!reading || !reading.date) continue;
    const start = text.indexOf(reading.text, found.index + found[1].length);
    hits.push({
      rank: finder.rank,
      date: reading.date,
      match: { start, end: start + reading.text.length, text: reading.text }
    });
  }
  return hits;
}

/** @param {string} text the thought @param {string} writtenDate ISO day (or ISO time) it was written
 * @returns {DayFound|null} the date and where the words sit in the text, or null when no day is named */
function findDayInText(text, writtenDate) {
  if (typeof text !== 'string' || typeof writtenDate !== 'string') return null;
  const written = writtenDate.slice(0, ISO_LENGTH);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(written)) return null;
  const hits = FINDERS.flatMap((finder) => collect(text, finder, written));
  hits.sort((left, right) => left.rank - right.rank || left.match.start - right.match.start);
  return hits.length > 0 ? { date: hits[0].date, match: hits[0].match } : null;
}

if (typeof module !== 'undefined') {
  module.exports = { findDayInText };
}
