// caps: none
/* eslint-disable no-magic-numbers --
   the grid is 12 columns and the allowed gutter lines are the user's (2026-11-11: quarters and thirds). */
// Tapestry (art): the shared gutter lines of the desktop Home feed (rule 68): a 12-column grid with 20 px gaps at any
// feed width, the columns after which an upright gutter may start (3, 4, 6, 8, 9), and the pixel width of a span of
// columns. Whole pixels: a line is rounded once from the exact grid, and every span is the difference of two lines, so
// neighbouring spans always add up to the row with their gutters. Pure: no Obsidian, no DOM. Tested in Node:
// tapestry/test/art/look-gutter-lines.test.js.
const { LOOK_GUTTER } = require('./look-tokens.ts');

const GRID_COLUMNS = 12;
/** The columns a gutter may start after: quarters (3, 9), thirds (4, 8) and the half (6). */
const GUTTER_COLUMNS = [3, 4, 6, 8, 9];

/** One column's exact width (a fraction of a pixel at most widths). */
const getColumnW = (total: number): number => (total - (GRID_COLUMNS - 1) * LOOK_GUTTER) / GRID_COLUMNS;

/** Where the right edge of column `column` (1 to 12) sits, in whole pixels from the feed's left edge. */
const getColumnEnd = (total: number, column: number): number =>
  Math.round(column * getColumnW(total) + (column - 1) * LOOK_GUTTER);

/** Where a gutter after `column` starts: the same pixel as that column's right edge. */
const getGutterLine = getColumnEnd;

/** The x of every allowed gutter start at this feed width. */
const getGutterLines = (total: number): number[] => GUTTER_COLUMNS.map((column) => getColumnEnd(total, column));

/** The x of the left edge of column `column` (1 to 12). */
const getColumnStart = (total: number, column: number): number =>
  column === 1 ? 0 : getColumnEnd(total, column - 1) + LOOK_GUTTER;

/** The pixel width of the columns `first` to `last` (1 to 12, both included), gutters between them counted in. */
const getSpanW = (total: number, first: number, last: number): number =>
  getColumnEnd(total, last) - getColumnStart(total, first);

/** Whether a gutter that starts at `start` sits on an allowed line (within `slack` px, 0 by default). */
const isOnGutterLine = (total: number, start: number, slack = 0): boolean =>
  getGutterLines(total).some((line) => Math.abs(line - start) <= slack);

if (typeof module !== 'undefined')
  module.exports = {
    GRID_COLUMNS,
    GUTTER_COLUMNS,
    getColumnEnd,
    getColumnStart,
    getColumnW,
    getGutterLine,
    getGutterLines,
    getSpanW,
    isOnGutterLine
  };
