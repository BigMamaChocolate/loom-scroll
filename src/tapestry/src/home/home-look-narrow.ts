// caps: none
// Tapestry (view): Work Home, Look 2: the narrow recipe, below 900 px. There is no board: one column, one slot to a
// line. A text card grows to its words (its height is a minimum), a picture or a cover keeps a set height, the
// decoration of the wide rows (tonal tiles, the small circle that overlaps the lead picture) is left out, and a row
// with nothing left is gone. Corners keep their sets, capped. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/home/home-look-narrow.test.js and the golden test.
const { LOOK_CORNERS, LOOK_GUTTER } = require('../art/look-tokens.ts');
const { getDressedPart, getPartShape } = require('./home-card-language.ts');
import type { Part, Row } from '../types/look-pack';

const NARROW_CAP = 88;
const CARD_H = 220;
const COVER_H = 220;
/** The picture parts, and how tall each is in one column; the card parts below are minimums that grow. */
const PICTURE_H: Record<string, number> = { sync: 300, circle: 300, port: 300, lead: 320, tonal: 240 };
const CARD_MIN_H: Record<string, number> = {
  verbal: 260,
  thin: 320,
  recap: 280,
  leaf: 260,
  quote: 280,
  panel: 300,
  guess: 200
};
/** Parts that only overlap another on the board; one column has no use for them. */
const LEFT_OUT = new Set(['foot']);

/** Parts whose line art is left out in the column: grown text runs across it (Contradictions, its twin figures). */
const NO_LINES = new Set(['contra']);

// (a card with no data holds a place for its interlock; one column has no interlock, so it is left out)
const isDecor = (part: Part): boolean => part.source.kind === 'tile' || LEFT_OUT.has(part.id);

/** The height of a part in one column, and whether it grows to its words. */
function getNarrowSize(part: Part): { h: number; canGrow: boolean } {
  if (part.source.kind === 'end') return { h: part.rect.h, canGrow: false };
  if (part.source.kind === 'cover' || part.source.kind === 'add-project') return { h: COVER_H, canGrow: false };
  const picture = PICTURE_H[part.id];
  if (picture !== undefined) return { h: picture, canGrow: false };
  return { h: CARD_MIN_H[part.id] ?? CARD_H, canGrow: true };
}

/** Below 900 px: every part one full-width line, same corner sets (capped), no interlock cuts. */
function getLookNarrow(rows: Row[], total = 0) {
  const out = [];
  for (const row of rows) {
    let top = 0;
    const parts = row.parts
      .filter((part) => !isDecor(part))
      .map((part) => {
        const { h, canGrow } = getNarrowSize(part),
          corners = (part.r ?? LOOK_CORNERS).map((corner) => Math.min(corner, NARROW_CAP));
        const line = {
          ...getDressedPart(
            { id: part.id, source: part.source, tone: part.tone, art: part.art },
            getPartShape({ w: 'full', h }, total)
          ),
          symbol: NO_LINES.has(part.id) ? undefined : part.symbol,
          tileSymbol: part.tileSymbol,
          r: corners,
          canGrow: canGrow || undefined,
          rect: { x: 0, y: top, w: 'full', h }
        };
        top += h + LOOK_GUTTER;
        return line;
      });
    if (parts.length)
      out.push({
        key: row.key,
        parts,
        contentH: Math.max(0, top - LOOK_GUTTER),
        padBottom: row.padBottom,
        more: row.more
      });
  }
  return out;
}

if (typeof module !== 'undefined') module.exports = { PICTURE_H, COVER_H, NO_LINES, getLookNarrow };
