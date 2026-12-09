// caps: none
// Scratch ISO day arithmetic: add days to an ISO day, build an ISO day from year/month/day (null when the day does
// not exist), days in a month. No clock and no time zones. Pure (tested in Node: test/scratch-page/add-days.test.js).

const MS_PER_DAY = 86400000;
const MONTHS_IN_YEAR = 12;
const YEAR_WIDTH = 4;
const PART_WIDTH = 2;

/** @param {number} value @param {number} width @returns {string} the number with leading zeros */
function pad(value, width) {
  return String(value).padStart(width, '0');
}

/** @param {number} year @param {number} month 1-12 @returns {number} how many days the month has */
function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** @param {number} year @param {number} month 1-12 @param {number} day
 * @returns {string|null} 'YYYY-MM-DD', or null when that day does not exist */
function makeIsoDay(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > MONTHS_IN_YEAR || day < 1 || day > getDaysInMonth(year, month)) return null;
  return `${pad(year, YEAR_WIDTH)}-${pad(month, PART_WIDTH)}-${pad(day, PART_WIDTH)}`;
}

/** @param {string} iso ISO day @param {number} count whole days to add
 * @returns {string} the ISO day count days later */
function addDays(iso, count) {
  const [year, month, day] = iso.split('-').map(Number);
  const moved = new Date(Date.UTC(year, month - 1, day) + count * MS_PER_DAY);
  return makeIsoDay(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

if (typeof module !== 'undefined') {
  module.exports = { addDays, makeIsoDay, getDaysInMonth };
}
