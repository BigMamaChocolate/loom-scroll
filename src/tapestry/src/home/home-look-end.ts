// caps: none
// Tapestry (view): Work Home: today's rows without the end bar. When the host offers tides (home-tides.ts) the tides
// run straight on from today's last row, so the board's end bar ("That's everything for now") is not drawn. The row it
// closed ends where its last card ends, so no gap is left; a row that held only the end bar goes. Pure: no Obsidian,
// no DOM. Tested in Node: tapestry/test/home/home-look-end.test.js.
const { getBottomOf } = require('./home-look-pack.ts');
const { dropEmptyRows } = require('./home-look-empty-rows.ts');
const { getQuietRows } = require('./home-look-quiet-tiles.ts');
import type { Row } from '../types/look-pack';

const isEnd = (part: Row['parts'][number]): boolean => part.source.kind === 'end';

/** The rows with every end part taken out (the input is not changed). */
function dropTodayEnd(rows: Row[]): Row[] {
  return rows
    .map((row) => {
      if (!row.parts.some(isEnd)) return row;
      const parts = row.parts.filter((part) => !isEnd(part));
      return { ...row, parts, contentH: getBottomOf(parts) };
    })
    .filter((row) => row.parts.length);
}

/** The end bar's least height: its 44 px button with 20 px above and below it (words keep 20 px from a card's edge). */
const END_BAR_HEIGHT = 84;

/** The rows with every end bar at least END_BAR_HEIGHT tall, its row grown to hold it (the input is not changed). */
function growTodayEnd(rows: Row[]): Row[] {
  return rows.map((row) => {
    if (!row.parts.some(isEnd)) return row;
    const parts = row.parts.map((part) =>
      isEnd(part) ? { ...part, rect: { ...part.rect, h: Math.max(part.rect.h, END_BAR_HEIGHT) } } : part
    );
    return { ...row, parts, contentH: Math.max(row.contentH, getBottomOf(parts)) };
  });
}

/** The end part of the rows, if one is there (the last end card copies its look). */
function findTodayEnd(rows: Row[]): Row['parts'][number] | undefined {
  return rows.flatMap((row) => row.parts).find(isEnd);
}

/** Today's rows as they are drawn: without the end bar when the tides run on from them, and without any row that has
 *  nothing in it and no button to offer (home-look-empty-rows.ts). `host.hasEmptyAction(label)`: the view's answer
 *  whether an empty card of that label has a button (none when the host cannot say). */
function getTodayRows(
  rows: Row[],
  isEndDropped: boolean,
  host?: { hasEmptyAction?: (label: string) => boolean }
): Row[] {
  const hasAction = (label: string) => !!host?.hasEmptyAction?.(label);
  // (a missing card with no button that is left in a row that stays: a quiet tile, home-look-quiet-tiles.ts)
  return getQuietRows(dropEmptyRows(isEndDropped ? dropTodayEnd(rows) : growTodayEnd(rows), hasAction), hasAction);
}

if (typeof module !== 'undefined') module.exports = { dropTodayEnd, findTodayEnd, getTodayRows };
