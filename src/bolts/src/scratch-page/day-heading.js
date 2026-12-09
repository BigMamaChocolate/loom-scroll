// caps: none
// Scratch day heading: the words shown for a day (the file keeps the ISO date). Today, Yesterday, the day name for days
// 2-6 (also across a year change), "Tuesday 3 Nov" from day 7, and the year added when it is another year. A future day
// gets the full date. Today is passed in; there is no clock here. Pure (tested in Node:
// test/scratch-page/day-heading.test.js).
const { getDaysBetween, getDateParts, WEEKDAYS, MONTHS } = require('./iso-date.js');

const NAME_ONLY_FROM = 2;
const FULL_DATE_FROM = 7;
const SHORT_MONTH_LENGTH = 3;

/** @param {string} day ISO day @param {string} today ISO day @returns {string} the heading words for the day */
function getDayHeading(day, today) {
  const age = getDaysBetween(day, today);
  const parts = getDateParts(day);
  const name = WEEKDAYS[parts.weekday];
  if (age === 0) return 'Today';
  if (age === 1) return 'Yesterday';
  if (age >= NAME_ONLY_FROM && age < FULL_DATE_FROM) return name;
  const full = `${name} ${parts.day} ${MONTHS[parts.month - 1].slice(0, SHORT_MONTH_LENGTH)}`;
  return parts.year === getDateParts(today).year ? full : `${full} ${parts.year}`;
}

if (typeof module !== 'undefined') {
  module.exports = { getDayHeading };
}
