// caps: none
// Tapestry (view): Home, the desktop card's one button row: which buttons stay in the row and which wait under "...".
// A card with two buttons or fewer keeps them all (nothing to hide). More than two: the first loud button is the solid
// one, the next loud one the single outline button, and everything else (quiet buttons, further loud ones) goes under
// "..." in its own order. Pure: no Obsidian, no DOM. The phone has its own width-aware rule (home-phone-card-rules.ts).
// Tested in Node: tapestry/test/home/home-desktop-row-rules.test.js.

/** Up to this many buttons stay in the row with no "..." at all. */
const MAX_WITHOUT_MORE = 2;

/** The solid and the outline label may be this many characters together (11 px caps, a narrow card's row holds about
 *  that); longer pairs keep only the solid button and the outline one goes under "..." too. */
const MAX_PAIR_CHARS = 24;

type RowButton = { isQuiet: boolean; chars?: number };
type RowSplit = { main: number; alt: number; menu: number[] };

/** `main` is the solid button's index (the first loud one, else the first), `alt` the one outline button (-1 for
 *  none), `menu` the indexes that wait under "...". */
function getDesktopRowSplit(buttons: RowButton[], hasTaken = false): RowSplit {
  if (!buttons.length) return { main: -1, alt: -1, menu: [] };
  const loud = buttons.map((button, index) => (button.isQuiet ? -1 : index)).filter((index) => index >= 0),
    main = loud.length ? loud[0] : 0;
  // (when the card's own-note button was taken out, no quiet link takes its place in the row: they all go
  // under "..." with the leftovers; a loud button keeps its place)
  if (hasTaken && !loud.length) return { main: -1, alt: -1, menu: buttons.map((_button, index) => index) };
  if (!hasTaken && buttons.length <= MAX_WITHOUT_MORE) {
    const other = buttons.findIndex((_button, index) => index !== main);
    return { main, alt: other, menu: [] };
  }
  const hasPair = loud.length > 1 && (buttons[main].chars || 0) + (buttons[loud[1]].chars || 0) <= MAX_PAIR_CHARS,
    alt = hasPair ? loud[1] : -1,
    menu = buttons.map((_button, index) => index).filter((index) => index !== main && index !== alt);
  return { main, alt, menu };
}

if (typeof module !== 'undefined') module.exports = { getDesktopRowSplit, MAX_WITHOUT_MORE };
