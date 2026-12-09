// caps: none
// Todo filing, the two lines a Scratch todo becomes in a project note:
//   - [ ] Replace the CPAP hose
//     from Scratch · 14 Nov
// The date is the day of the thought (day and short English month). Pure (tested in Node:
// test/todo-filing/todo-note-lines.test.js).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_AT_START = /^(\d{4})-(\d{2})-(\d{2})/;
const FROM_WORDS = 'from Scratch';
const SEPARATOR = ' · ';

/** @param {string|null|undefined} day an ISO day or time @returns {string} "14 Nov", or '' when it does not read */
function getShortDate(day) {
  const found = DAY_AT_START.exec(String(day || ''));
  const month = found ? Number(found[2]) : 0;
  return found && month >= 1 && month <= MONTHS.length ? `${Number(found[3])} ${MONTHS[month - 1]}` : '';
}

/** @param {string} words the todo's words @param {string} day the thought's day (ISO)
 * @returns {string[]} the checkbox line and the indented "from Scratch" line (no line ends) */
function getTodoLines(words, day) {
  const text = String(words || '')
    .replace(/\s+/g, ' ')
    .trim();
  const date = getShortDate(day);
  return [`- [ ] ${text}`, `  ${FROM_WORDS}${date ? SEPARATOR + date : ''}`];
}

if (typeof module !== 'undefined') module.exports = { getTodoLines, getShortDate };
