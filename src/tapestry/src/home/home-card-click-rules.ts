// caps: none
// Tapestry (view): Home: a click on a card's body opens the card's note (user, 2026-11-09: "clicking anywhere in the
// card, outside of buttons, should just open the note"). The facts about the click go in, a yes or no comes out; the
// card's act (home-cards.ts actCardOpen) gathers the facts. A button, link, field or player keeps its own act (the
// nearest act under the click wins, home-acts.ts), so this only decides for what has none.
//   getShouldOpenNote({ path, isInteractive, hasSelection, movedPx }) -> boolean
//   getCardOpenPath(card) -> the one note the card's Open note button opens, or '' when it has none (a list of several
//   notes opens nothing as a whole: its rows open their own)
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-card-click-rules.test.js.
const { getTypesWith } = require('./card-type-looks.ts');

/** A pointer that moved further than this between press and release was a drag or a scroll, not a click. */
const MAX_CLICK_MOVE_PX = 6;
/** Card types that hold several notes as rows. */
const LIST_TYPES: string[] = getTypesWith('list');

type ClickFacts = { path: string; isInteractive: boolean; hasSelection: boolean; movedPx: number };
type OpenCard = { type?: string; paths?: string[]; actions?: { id?: string; path?: string }[] };

function getShouldOpenNote(facts: ClickFacts): boolean {
  return !!facts.path && !facts.isInteractive && !facts.hasSelection && facts.movedPx <= MAX_CLICK_MOVE_PX;
}

function getCardOpenPath(card: OpenCard): string {
  if (LIST_TYPES.includes(card.type || '')) return '';
  const open = (card.actions || []).find((act) => act.id === 'open' && act.path),
    paths = Array.isArray(card.paths) ? card.paths : [];
  if (open) return String(open.path);
  return paths.length === 1 ? String(paths[0]) : '';
}

/** (Desktop) the indexes of the buttons whose only job is to open the note a click on the card opens. They
 *  leave the button row and head the "..." list. Only a click-openable card, and only the same path. */
function getOwnNoteButtons(card: OpenCard, buttons: { id?: string; path?: string }[]): number[] {
  const own = getCardOpenPath(card);
  if (!own) return [];
  return buttons
    .map((button, index) => (button.id === 'open' && button.path === own ? index : -1))
    .filter((i) => i >= 0);
}

if (typeof module !== 'undefined')
  module.exports = { getShouldOpenNote, getCardOpenPath, getOwnNoteButtons, MAX_CLICK_MOVE_PX, LIST_TYPES };
