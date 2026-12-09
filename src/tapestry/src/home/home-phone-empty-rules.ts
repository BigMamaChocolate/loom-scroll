// caps: none
// Tapestry (view): Home, the phone's empty cards (user, 2026-11-11: "on mobile, hide empty cards"). A card that only
// says "Nothing here today" is not drawn on the phone; one that offers a button ("Add a project") stays, since hiding
// it would make the button unreachable. A row left with nothing visible (every card hidden, or every part drawn at zero
// height) loses its label and subtext too. Pure: no Obsidian, no DOM. The plan (home-look-phone.ts) drops the hidden
// cards before it groups them, so a horn whose partner is hidden is one plain card; the desktop is not touched.
// Tested in Node: tapestry/test/home/home-phone-empty-rules.test.js.

type HasAction = (label: string) => boolean;
type PartSource = { kind: string; label?: string };

/** @param part a part of the board @param hasAction whether an empty card of this label offers a button (none: no)
 * @returns {boolean} the phone does not draw the part: an empty card with no button */
function isPhoneCardHidden(part: { source: PartSource }, hasAction: HasAction = () => false): boolean {
  return part.source.kind === 'empty' && !hasAction(part.source.label || '');
}

/** @param heights the drawn height (px) of each part of a row @returns {boolean} nothing in the row is visible */
function isRowVoid(heights: number[]): boolean {
  return heights.every((height) => !height);
}

if (typeof module !== 'undefined') module.exports = { isPhoneCardHidden, isRowVoid };
