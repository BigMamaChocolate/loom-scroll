// caps: none
// Tapestry (view): Home: a phone Motif card must hold all its words inside its shape (nothing cut by a curve). A part
// is never made taller than the card template (home-phone-motif-rules.ts, 2026-11-09), so when one is cut there is no
// stretch to try: the tide is drawn as plain template cards at once (home-tides.ts tideFitMotifs).
// Pure: no Obsidian. Tested in Node: tapestry/test/home/home-tides-fit.test.js.

/** The row-height stretches tried in turn: none (a part never grows past the template height). */
const GROW_STEPS: number[] = [];
/** What `grow` means for plain boxes. */
const PLAIN = 0;

/** The next stretch after `now` (1 when none was tried), or PLAIN when every step is used up. */
function getNextGrow(now: number | undefined): number {
  return GROW_STEPS.find((step) => step > (now ?? 1)) ?? PLAIN;
}

/** Whether a card's words reach past its box (a pixel of rounding is let go). */
function isCut(card: { clientHeight: number; scrollHeight: number } | null): boolean {
  return !!card && card.clientHeight > 0 && card.scrollHeight > card.clientHeight + 1;
}

if (typeof module !== 'undefined') module.exports = { GROW_STEPS, PLAIN, getNextGrow, isCut };
