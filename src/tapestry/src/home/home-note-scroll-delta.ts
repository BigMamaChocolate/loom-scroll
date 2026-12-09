// caps: none
// Tapestry (view): Home, the phone's "Add thought" field. Pure: how far the page must move so the card's foot (the
// field and the buttons under it) ends a margin above the keyboard. 0 when it is already clear. The DOM work is in
// home-card-note.ts.

/** Px the page scrolls down. footBottom: the card foot's bottom; viewBottom: the keyboard's top (visible bottom). */
function getNoteScrollDelta(footBottom: number, viewBottom: number, margin: number): number {
  if (!Number.isFinite(footBottom) || !Number.isFinite(viewBottom)) return 0;
  return Math.max(0, Math.ceil(footBottom + margin - viewBottom));
}

if (typeof module !== 'undefined') module.exports = { getNoteScrollDelta };
