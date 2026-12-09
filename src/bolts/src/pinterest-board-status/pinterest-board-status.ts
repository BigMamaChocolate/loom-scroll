// caps: none
// Bolts (pure): the one status line under a board in settings.
// getBoardStatusLine(state, today) -> "N pictures, checked today" | "link not working" | "not checked yet"
// Tested in Node (test/pinterest-board-status/pinterest-board-status.test.js).
type BoardState = { links?: string[]; checkedOn?: string; isFailed?: boolean };

function getBoardStatusLine(state: BoardState | undefined, today: string): string {
  if (!state || (!state.checkedOn && !state.isFailed)) return 'not checked yet';
  if (state.isFailed) return 'link not working';
  const count = (state.links || []).length;
  const noun = count === 1 ? ' picture' : ' pictures';
  return count + noun + ', checked ' + (state.checkedOn === today ? 'today' : state.checkedOn);
}

if (typeof module !== 'undefined') module.exports = { getBoardStatusLine };
