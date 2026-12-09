// caps: none
// Scratch page dates: plain 'YYYY-MM-DD' strings, no clock and no time zones (the caller passes today in). Counts whole
// days between two ISO days and names weekdays and months. Pure (tested in Node: test/scratch-page/iso-date.test.js).

/** @typedef {{ year: number, month: number, day: number, weekday: number }} DateParts month 1-12, weekday 0 = Sunday */

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];
const MS_PER_DAY = 86400000;

/** @param {string} iso 'YYYY-MM-DD' @returns {DateParts} */
function getDateParts(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}

/** @param {string} iso @returns {number} the day as a whole number of days since 1970-01-01 */
function toDayNumber(iso) {
  const { year, month, day } = getDateParts(iso);
  return Math.round(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

/** @param {string} day ISO day @param {string} today ISO day @returns {number} how many days before today the day is
 * (0 = today, negative = in the future) */
function getDaysBetween(day, today) {
  return toDayNumber(today) - toDayNumber(day);
}

if (typeof module !== 'undefined') {
  module.exports = { getDaysBetween, getDateParts, WEEKDAYS, MONTHS };
}
