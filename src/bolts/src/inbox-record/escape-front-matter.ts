// caps: none
// A value as a front matter string: in double quotes, with `\` doubled (a lone one would break the line) and a double
// quote turned into a single quote.
// getQuotedValue(value) -> '"..."'
// Tested in Node (test/inbox-record/escape-front-matter.test.js).
const getQuotedValue = (value: unknown): string =>
  `"${String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, "'")}"`;

if (typeof module !== 'undefined') module.exports = { getQuotedValue };
