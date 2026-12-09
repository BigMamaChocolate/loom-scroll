// caps: none
// Tapestry (view): Home, Look 2: a row with nothing in it disappears, header and all (design law: an empty row
// disappears, user OK 2026-11-10). It runs on the rows as they are finally planned, after the seats are given
// (home-look-seats.ts), so "nothing in it" means every card still has no data. A row with one card with content, a
// cover, a zone, the end bar or cards behind its "See all" stays exactly as it is; the rows are in the page's flow, so
// the neighbours close up with their own spacing and no gap is left. Pure: no Obsidian, no DOM. Tested in Node:
// tapestry/test/home/home-look-empty-rows.test.js.
import type { Row } from '../types/look-pack';

const isNothing = (part: Row['parts'][number]): boolean => part.source.kind === 'empty' || part.source.kind === 'tile';

type HasAction = (label: string) => boolean;

/** Whether a part is an empty card whose label offers a button ("Add a project": no button is ever removed). */
const isActionCard = (part: Row['parts'][number], hasAction: HasAction): boolean =>
  part.source.kind === 'empty' && hasAction(part.source.label);

/** Whether a row has only empty cards (and wordless tiles beside them), at least one empty card, no card that offers
 *  a button (`hasAction` asks by the card's label; none by default) and no "See all". */
function isRowEmpty(row: Row, hasAction: HasAction = () => false): boolean {
  return (
    !row.more &&
    row.parts.every(isNothing) &&
    row.parts.some((part) => part.source.kind === 'empty') &&
    !row.parts.some((part) => isActionCard(part, hasAction))
  );
}

/** The rows without the ones that have nothing in them (the input is not changed). */
function dropEmptyRows(rows: Row[], hasAction?: HasAction): Row[] {
  return rows.filter((row) => !isRowEmpty(row, hasAction));
}

if (typeof module !== 'undefined') module.exports = { dropEmptyRows, isRowEmpty };
