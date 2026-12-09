// caps: none
// Tapestry (pure): how a card note's time reads under its card, the same as the `## Notes` lines read back
// (bolts/src/card-note/card-note.ts getLastNotes).
// getNoteWhen(date) -> "9 Nov, 2:05 PM"
// Tested in Node: tapestry/test/home/home-note-when.test.js.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOON = 12;
const MINUTE_WIDTH = 2;

function getNoteWhen(moment: Date): string {
  const hour = moment.getHours() % NOON || NOON;
  const minutes = String(moment.getMinutes()).padStart(MINUTE_WIDTH, '0');
  const half = moment.getHours() < NOON ? 'AM' : 'PM';
  return `${moment.getDate()} ${MONTHS[moment.getMonth()]}, ${hour}:${minutes} ${half}`;
}

if (typeof module !== 'undefined') module.exports = { getNoteWhen };
