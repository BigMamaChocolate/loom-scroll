// caps: none
// Bolts (pure): the two YAML values that are not plain JavaScript: a date (2026-10-05) and a date-time
// (2026-10-05T14:30:00). PyYAML reads them as date and datetime objects and writes them back unquoted; here they are
// small tagged objects so a note's front matter keeps them as dates.
// makeYamlDate(iso), makeYamlDateTime(text), isYamlDate(value), isYamlDateTime(value)
// Tested in Node (test/atomic-note-format/yaml-value.test.js).
const HOUR_DIGITS = 2;
const DATE_TIME_PARTS = /^(\d{4}-\d{2}-\d{2})[Tt ]+(\d{1,2}):(\d{2})(?::(\d{2}))?/;

/** @typedef {{yamlType: 'date', iso: string}} YamlDate */
/** @typedef {{yamlType: 'datetime', iso: string}} YamlDateTime */

/** @param {string} iso "2026-10-05" @returns {YamlDate} */
function makeYamlDate(iso: string) {
  return { yamlType: 'date', iso };
}

/** @param {string} text "2026-10-05T14:30", "2026-10-05 14:30:09.5" ... @returns {YamlDateTime} seconds, no fraction */
function makeYamlDateTime(text: string) {
  const parts = DATE_TIME_PARTS.exec(text);
  if (!parts) return { yamlType: 'datetime', iso: text };
  const [, day, hour, minute, second = '00'] = parts;
  return { yamlType: 'datetime', iso: `${day}T${hour.padStart(HOUR_DIGITS, '0')}:${minute}:${second}` };
}

/** @param {unknown} value @returns {boolean} */
function isYamlDate(value: unknown): boolean {
  return Boolean(value) && typeof value === 'object' && (value as { yamlType?: string }).yamlType === 'date';
}

/** @param {unknown} value @returns {boolean} */
function isYamlDateTime(value: unknown): boolean {
  return Boolean(value) && typeof value === 'object' && (value as { yamlType?: string }).yamlType === 'datetime';
}

if (typeof module !== 'undefined') module.exports = { makeYamlDate, makeYamlDateTime, isYamlDate, isYamlDateTime };
