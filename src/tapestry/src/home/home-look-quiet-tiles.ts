// caps: none
// Tapestry (pure): Home, desktop: a missing card is a quiet tile. After the seats are given and the rows with nothing
// in them are gone, an empty card that no card could take and that offers no button, stay or sample is drawn as a
// wordless tinted tile with its symbol, in its own place and shape (rules/laws.md, "When your notes do not match the
// mock": "stays as a quiet tinted tile with its symbol"; "an empty card is a quiet tile, never a nudge"). A card with a
// button keeps its words and its button. Pure: rows in, rows out.
// Tested in Node: tapestry/test/home/home-look-quiet-tiles.test.js.
import type { Row } from '../types/look-pack';

/** The eight symbols, in the order a tile with no symbol of its own takes them (neighbours differ). */
const QUIET_SYMBOLS = ['gate', 'halo', 'rosette', 'compass', 'crescent', 'sunburst', 'twin', 'venn'];

type HasAction = (label: string) => boolean;
type Part = Row['parts'][number];

/** One empty card as a tile: its symbol (its own, else the next of the eight), its place, shape and Art kept. */
function getQuietPart(part: Part, order: number): Part {
  const symbol = part.symbol ?? part.tileSymbol ?? QUIET_SYMBOLS[order % QUIET_SYMBOLS.length];
  return { ...part, source: { kind: 'tile' }, symbol, tileSymbol: symbol };
}

/** @returns the rows with each empty card that offers no button as a quiet tile (the input is not changed) */
function getQuietRows(rows: Row[], hasAction: HasAction): Row[] {
  let order = 0;
  return rows.map((row) => ({
    ...row,
    parts: row.parts.map((part) => {
      order++;
      const isQuiet = part.source.kind === 'empty' && !hasAction(part.source.label);
      return isQuiet ? getQuietPart(part, order - 1) : part;
    })
  }));
}

if (typeof module !== 'undefined') module.exports = { getQuietRows };
