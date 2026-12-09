// caps: none
// Bolts (pure): is a board due a check on Home open? On, and not checked today.
// isBoardDue(board, checkedOn, today) -> boolean (days are 'YYYY-MM-DD')
// Tested in Node (test/pinterest-board-due/pinterest-board-due.test.js).
const isBoardDue = (board: { isOn?: boolean }, checkedOn: string | undefined, today: string): boolean =>
  !!board && board.isOn === true && checkedOn !== today;

if (typeof module !== 'undefined') module.exports = { isBoardDue };
