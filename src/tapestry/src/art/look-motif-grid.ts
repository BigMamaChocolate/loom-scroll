// caps: none
// Tapestry (art): reading a Motif's grid (the approved shape catalog, look-catalog.ts). A grid of cells is shared out
// between cards; these say which card owns a cell, which cards meet round a grid point, where one card wraps three
// quarters of a point (so the fourth turns its corner inside it), and which cards a leaf or a text box's tail belong
// to. Read by the layout (look-motif-layout.ts). Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/art/look-motif-layout.test.js.

type Point = [number, number];
type Grid = { rows: number; cols: number; cells: number[] };

const OUTSIDE = -1;
const ALL_BUT_ONE = 3; // (quarters a wrapping card holds round a point)
const HALF_CELLS = 2; // (a tail's cell is given in half cells)

/** The card of the cell at a column and row; OUTSIDE off the grid. */
const getOwner = (grid: Grid, col: number, row: number): number =>
  col < 0 || row < 0 || col >= grid.cols || row >= grid.rows ? OUTSIDE : grid.cells[row * grid.cols + col];

/** The four cells round a grid point (columns i - 1 and i, rows j - 1 and j): upper left, upper right, lower right,
 *  lower left. */
const getQuarters = (grid: Grid, [col, row]: Point): number[] => [
  getOwner(grid, col - 1, row - 1),
  getOwner(grid, col, row - 1),
  getOwner(grid, col, row),
  getOwner(grid, col - 1, row)
];

/** The grid points inside the grid (not on its edge). */
const listInnerPoints = (rows: number, cols: number): Point[] =>
  Array.from({ length: (cols - 1) * (rows - 1) }, (_, index) => [
    1 + (index % (cols - 1)),
    1 + Math.floor(index / (cols - 1))
  ]);

/** Where one card wraps three quarters of a point: [wrapping card, turning card]. */
function getTurnAt(quarters: number[]): [number, number] | null {
  for (const card of new Set(quarters)) {
    const count = quarters.filter((owner) => owner === card).length;
    if (count === ALL_BUT_ONE) return [card, quarters.find((owner) => owner !== card) as number];
  }
  return null;
}

/** The card a leaf belongs to: the one whose box has the two points as opposite corners. */
const getLeafCard = (grid: Grid, [first, second]: Point[]): number =>
  getOwner(grid, Math.min(first[0], second[0]), Math.min(first[1], second[1]));

/** A text box's card and the neighbour its tail curves round (the tail: its board-edge point and its cell's centre
 *  in half cells). */
function getTailCards(grid: Grid, [point, cell]: Point[]): { card: number; neighbour: number } {
  const card = getOwner(grid, (cell[0] - 1) / HALF_CELLS, (cell[1] - 1) / HALF_CELLS),
    neighbour = getQuarters(grid, point).find((owner) => owner !== OUTSIDE && owner !== card) as number;
  return { card, neighbour };
}

if (typeof module !== 'undefined')
  module.exports = { OUTSIDE, getOwner, getQuarters, getTurnAt, listInnerPoints, getLeafCard, getTailCards };
