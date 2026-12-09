// caps: none
/* eslint-disable no-magic-numbers --
   the row caps are the planner's numbers (2026-11-11), shown to the user in the saved gutter mock. */
// Tapestry (art): the sizes a desktop Motif is tried at so its upright gutters sit on the shared lines (rule 68).
// The columns take the 12-column grid split nearest the catalog's own proportions (least squared miss) first; the
// rows are evened to the catalog's average and capped, never grown: 300 px for a one-row Motif, 240 px a row
// otherwise, then the next caps (300 / 320 / 340 and 240 / 260 / 280 / 300), each still never above the average, then
// the average itself. The caller lays each candidate out and keeps the first that passes. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/art/look-motif-aligned-sizes.test.js.
const { GRID_COLUMNS, GUTTER_COLUMNS, getSpanW } = require('./look-gutter-lines.ts');
const { LOOK_GUTTER } = require('./look-tokens.ts');

const ROWS_ONE = [300, 320, 340];
const ROWS_MANY = [240, 260, 280, 300];

type AlignedSizes = { colW: number[]; rowH: number[]; spans: number[] };

const getSum = (list: number[]): number => list.reduce((sum, value) => sum + value, 0);

/** Every way to share the 12 columns between `count` parts so that each gutter starts on an allowed line. */
function listSpans(count: number): number[][] {
  const found: number[][] = [];
  const walk = (spans: number[], used: number) => {
    if (spans.length === count - 1) {
      found.push([...spans, GRID_COLUMNS - used]);
      return;
    }
    for (const line of GUTTER_COLUMNS) if (line > used) walk([...spans, line - used], line);
  };
  walk([], 0);
  return found;
}

/** The pixel widths of consecutive spans of columns at a feed width. */
function toWidths(spans: number[], total: number): number[] {
  let first = 1;
  return spans.map((span) => {
    const width = getSpanW(total, first, first + span - 1);
    first += span;
    return width;
  });
}

/** The column spans of the grid nearest the catalog's proportions first. */
function rankSpans(colW: number[], total: number): number[][] {
  const room = total - (colW.length - 1) * LOOK_GUTTER,
    wanted = colW.map((size) => (size / getSum(colW)) * room),
    getMiss = (spans: number[]) => getSum(toWidths(spans, total).map((width, index) => (width - wanted[index]) ** 2));
  return listSpans(colW.length)
    .map((spans) => ({ spans, miss: getMiss(spans) }))
    .sort((one, other) => one.miss - other.miss)
    .map((one) => one.spans);
}

/** The row heights tried, in turn: each cap held to the catalog's average, then the average. */
function listHeights(rowH: number[]): number[] {
  const average = Math.round(getSum(rowH) / rowH.length),
    caps = rowH.length === 1 ? ROWS_ONE : ROWS_MANY;
  return [...new Set([...caps.map((cap) => Math.min(cap, average)), average])];
}

/** The candidate sizes of a Motif at a feed width, best first: each column split (nearest first) with each height. */
function getAlignedSizes(colW: number[], rowH: number[], total: number): AlignedSizes[] {
  const heights = listHeights(rowH),
    tries: AlignedSizes[] = [];
  for (const spans of rankSpans(colW, total)) {
    const widths = toWidths(spans, total);
    for (const height of heights) tries.push({ colW: widths, rowH: rowH.map(() => height), spans });
  }
  return tries;
}

if (typeof module !== 'undefined') module.exports = { getAlignedSizes };
