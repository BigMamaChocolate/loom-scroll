// caps: none
// Tapestry (view): Home, desktop: after the clear pass, the glyphs of one row stand on one line (the sums are
// home-glyph-row-line.ts). Each row a placed part belongs to is read whole: every part whose glyph is automatic and
// showing (not a glyph that is kept, left out, scaled by the free-area fill, or Contradictions', which is placed on the
// Headlines words' line) joins; the moves are added to the places the clear pass gave them.
//   alignRowGlyphs(view, parts) -> moves the glyphs of the rows `parts` belong to
//   isThinFollowingWords(view, glyph) -> true for the thin card's glyph on the desktop page (it keeps clear of words)
// Run by keepGlyphsClear (home-look-clear.ts), inside its measuring class (a part not placed now is read at rest: its
// glyph's shapes are, home-glyph-rest-rect.ts); the measuring runs in the gate's Obsidian.
const { getRowLineMoves } = require('./home-glyph-row-line.ts');
const { isBitten } = require('./home-glyph-place.ts');
const { setGlyphClear } = require('./home-look-glyph.ts');
const { isGlyphComposed } = require('./home-glyph-clear.ts');

const GLYPH = ':scope > .wh-l2-sym:not(.wh-l2-frame)';

/** True for the thin card's glyph on the desktop page (not the phone, not the narrow one): its title starts top left,
 *  across the ornament, so the glyph keeps clear of the words like every glyph instead of staying as drawn. */
function isThinFollowingWords(view: any, glyph: HTMLElement): boolean {
  const symbol = glyph.className.replace(/.*wh-l2-sym-/, '');
  const isDesktop = !view.isLookPhone() && !view.feedEl?.classList.contains('wh-l2-narrow');
  return symbol === 'thin' && !isGlyphComposed({ symbol, isCover: false, isDesktop });
}

/** @returns the glyph holder of a part when it takes part in its row's line, else null */
function getRowGlyph(view: any, item: any): HTMLElement | null {
  const part: HTMLElement = item.el,
    glyph: HTMLElement | null = part.querySelector(GLYPH);
  if (!glyph || !part.offsetWidth || part.dataset.part === 'contra') return null;
  if (glyph.style.display === 'none' || glyph.style.getPropertyValue('scale')) return null;
  return view.isGlyphKept(item, glyph) ? null : glyph;
}

/** @returns what the row sum reads of a part (its glyph as drawn now, its card, words and shape), null when it does
 *  not take part */
function readRowGlyph(view: any, item: any, key: string) {
  const glyph = getRowGlyph(view, item),
    box = glyph && view.getLookGlyphBox(item.el);
  if (!glyph || !box) return null;
  return {
    id: key,
    top: item.el.offsetTop,
    glyph: box,
    card: { w: item.el.offsetWidth, h: item.el.offsetHeight },
    words: view.getLookGlyphWords(item.el),
    isInside: view.getLookInside(item),
    isBitten: isBitten(item.part),
    isTile: item.el.classList.contains('wh-l2-tile')
  };
}

/** Adds a move to the place the glyph has now (its translate, in the part's px). */
function addMove(glyph: HTMLElement, move: { dx: number; dy: number }, part: HTMLElement) {
  const [across, down] = (glyph.style.getPropertyValue('translate') || '0px 0px')
    .split(' ')
    .map((value) => parseFloat(value) || 0);
  setGlyphClear(part, glyph, { dx: across + move.dx, dy: down + move.dy });
}

/** Puts the glyphs of each row the parts belong to on one line; desktop only (the phone and the narrow page keep
 *  their own places). */
function alignRowGlyphs(view: any, parts: any[]) {
  if (view.isLookPhone() || view.feedEl?.classList.contains('wh-l2-narrow')) return;
  for (const items of view.getLookRowLines(parts, (item: any) => item).values()) {
    const entries = items.flatMap((item: any, index: number) => readRowGlyph(view, item, String(index)) || []);
    for (const move of getRowLineMoves(entries)) {
      const item = items[Number(move.id)];
      addMove(item.el.querySelector(GLYPH), move, item.el);
    }
  }
}

if (typeof module !== 'undefined') module.exports = { alignRowGlyphs, isThinFollowingWords };
