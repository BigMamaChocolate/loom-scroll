// caps: none
/* eslint-disable no-magic-numbers, id-length, local/no-vague-names --
   pixel geometry: the 28 px small corner, the room a card keeps beside a bite; x, y, w, h, r are pixels. */
// Tapestry (art): one Motif's grid (look-catalog.ts, read with look-motif-grid.ts) laid out in pixels, at the catalog's
// own sizes or at the Runner's width (look-motif-board.ts): column widths and row heights with one gutter
// between them, each card's outline (its corners: 28 px, a turning corner, or the wrapping card's inner corner, which
// is the turning corner plus one gutter, on one centre) and each circle with the bite it takes from every card round
// it (its radius plus one gutter, on its centre). The parts come out in the recipes' part format with their concentric
// partners. A leaf's two big corners take the big radius and its other two the small one; a text box's tail runs on
// past the gutter along the board's edge and is bitten by its neighbour's big corner plus one gutter, on one centre
// (the recipes' tail cut). Returns null when a radius does not fit its card. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/art/look-motif-layout.test.js.
const {
  getOwner,
  getQuarters,
  getTurnAt,
  listInnerPoints,
  getLeafCard,
  getTailCards
} = require('./look-motif-grid.ts');

type Point = [number, number];
type Idea = { rows: number; cols: number; cells: number[]; circles: Point[]; leaves?: Point[][]; tails?: Point[][] };
type Corner = {
  x: number;
  y: number;
  r: number;
  isOuter: boolean;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
};
/** big: a leaf's big corners and the corner a text box's tail curves round. */
type Sizes = {
  colW: number[];
  rowH: number[];
  gap: number;
  radius: number;
  turn: number;
  big?: number;
  outer: number[];
};
type Layout = { colX: number[]; rowY: number[]; w: number; h: number; sizes: Sizes };
type Turn = { point: Point; turn: [number, number] };
type Spot = { id: string; point: Point; x: number; y: number };
type Step = { point: Point; inward: Point; outward: Point };

const SMALL = 28;
const CLEAR = 56; // (the least solid a card keeps beyond a bite)

const getStarts = (sizes: number[], gap: number): number[] =>
  sizes.reduce(
    (starts: number[], size, index) => [...starts, index ? starts[index - 1] + sizes[index - 1] + gap : 0],
    []
  );

/** The edges of one cell that face away from its card, each with the card on its right (clockwise on screen). */
function getCellEdges(idea: Idea, card: number, [col, row]: Point): [Point, Point][] {
  const edges: [Point, Point][] = [];
  if (getOwner(idea, col, row - 1) !== card)
    edges.push([
      [col, row],
      [col + 1, row]
    ]);
  if (getOwner(idea, col + 1, row) !== card)
    edges.push([
      [col + 1, row],
      [col + 1, row + 1]
    ]);
  if (getOwner(idea, col, row + 1) !== card)
    edges.push([
      [col + 1, row + 1],
      [col, row + 1]
    ]);
  if (getOwner(idea, col - 1, row) !== card)
    edges.push([
      [col, row + 1],
      [col, row]
    ]);
  return edges;
}

/** The edges round a card on the grid. */
const getCardEdges = (idea: Idea, card: number): [Point, Point][] =>
  idea.cells.flatMap((owner, index) =>
    owner === card ? getCellEdges(idea, card, [index % idea.cols, Math.floor(index / idea.cols)]) : []
  );

const getWay = ([from, to]: [Point, Point]): Point => [Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1])];

/** A card's outline on the grid: its corner points in order, each with the way in and the way out. */
function traceCard(idea: Idea, card: number): Step[] {
  const edges = getCardEdges(idea, card),
    byStart = new Map(edges.map((edge) => [edge[0].join(','), edge])),
    loop: [Point, Point][] = [edges[0]];
  for (let next = byStart.get(edges[0][1].join(',')); next && next !== edges[0]; next = byStart.get(next[1].join(',')))
    loop.push(next);
  const steps = loop.map((edge, index) => ({
    point: edge[0],
    inward: getWay(loop[(index + loop.length - 1) % loop.length]),
    outward: getWay(edge)
  }));
  return steps.filter(({ inward, outward }) => inward[0] !== outward[0] || inward[1] !== outward[1]);
}

/** The pixel corner of a grid point on a card's outline: the vertical side gives x, the horizontal side gives y. */
function toPixels(step: Step, layout: Layout): { x: number; y: number } {
  const [i, j] = step.point,
    { colX, rowY, sizes } = layout,
    down = step.inward[1] !== 0 ? step.inward[1] : step.outward[1],
    across = step.inward[0] !== 0 ? step.inward[0] : step.outward[0];
  // (going down, the card is on the left of the line; going right, the card is below it)
  const x = down > 0 ? colX[i - 1] + sizes.colW[i - 1] : colX[i],
    y = across > 0 ? rowY[j] : rowY[j - 1] + sizes.rowH[j - 1];
  return { x, y };
}

/** Which board corner a grid point is (0 upper left, 1 upper right, 2 lower right, 3 lower left), or -1. */
const getBoardCorner = (idea: Idea, [i, j]: Point): number =>
  [
    [0, 0],
    [idea.cols, 0],
    [idea.cols, idea.rows],
    [0, idea.rows]
  ].findIndex(([x, y]) => x === i && y === j);

/** Whether every corner's radius fits its sides (two corners on one side never meet). */
function isFitting(corners: Corner[]): boolean {
  return corners.every((corner, index) => {
    const next = corners[(index + 1) % corners.length],
      length = Math.abs(next.x - corner.x) + Math.abs(next.y - corner.y);
    return corner.r + next.r <= length;
  });
}

/** Where a circle on a grid point sits: in the gutters' middle inside, flush with the edge on the edge. */
function getCircleCentre(idea: Idea, [i, j]: Point, layout: Layout): { x: number; y: number } {
  const { colX, rowY, w, h, sizes } = layout,
    r = sizes.radius,
    half = sizes.gap / 2;
  const x = i === 0 ? r : i === idea.cols ? w - r : colX[i] - half,
    y = j === 0 ? r : j === idea.rows ? h - r : rowY[j] - half;
  return { x, y };
}

/** The least size of each column or row line once a circle sits on grid line `at` (0 to the count). */
function getLeastLines(list: number[], at: number, sizes: { across: number; flush: number }): number[] {
  const count = list.length,
    wants = list.map(() => 0);
  if (at === 0) wants[0] = sizes.flush;
  else if (at === count) wants[at - 1] = sizes.flush;
  else wants.splice(at - 1, 2, sizes.across, sizes.across);
  return list.map((size, line) => Math.max(size, wants[line]));
}

/** The least width of each column and height of each row so every bite keeps CLEAR px of its cards. */
function getLeastSizes(idea: Idea, radius: number, gap: number): { colW: number[]; rowH: number[] } {
  const sizes = { across: radius + gap / 2 + CLEAR, flush: 2 * radius + gap + CLEAR };
  let colW: number[] = new Array(idea.cols).fill(0),
    rowH: number[] = new Array(idea.rows).fill(0);
  for (const [i, j] of idea.circles) {
    colW = getLeastLines(colW, i, sizes);
    rowH = getLeastLines(rowH, j, sizes);
  }
  return { colW, rowH };
}

/** Whether a card's cells hold a full line across its longer side (a T has one, a step does not). */
function hasFullLine(cells: Point[], cols: number, rows: number): boolean {
  const isWide = cols > rows,
    getLine = ([col, row]: Point): number => (isWide ? row : col),
    length = Math.max(cols, rows);
  return [...new Set(cells.map(getLine))].some(
    (line) => cells.filter((cell) => getLine(cell) === line).length === length
  );
}

/** A card's name from its cells: a leaf, a text box, a card, a long card, a big card, an L, a T or a step. */
function getCardName(idea: Idea, card: number): string {
  if ((idea.leaves || []).some((leaf) => getLeafCard(idea, leaf) === card)) return 'leaf card';
  if ((idea.tails || []).some((tail) => getTailCards(idea, tail).card === card)) return 'text box';
  const cells: Point[] = idea.cells.flatMap((owner, index) =>
      owner === card ? [[index % idea.cols, Math.floor(index / idea.cols)] as Point] : []
    ),
    cols = new Set(cells.map(([col]) => col)).size,
    rows = new Set(cells.map(([, row]) => row)).size;
  if (cells.length === 1) return 'card';
  if (cells.length === cols * rows) return cols > 1 && rows > 1 ? 'big card' : 'long card';
  const turns = listInnerPoints(idea.rows, idea.cols).filter(
    (point: Point) => getTurnAt(getQuarters(idea, point))?.[0] === card
  );
  if (turns.length < 2) return 'L card';
  return hasFullLine(cells, cols, rows) ? 'T card' : 'step card';
}

/** The rows (first row, last row) a card's cells run over. */
function getCardRows(idea: Idea, card: number): [number, number] {
  const rows = idea.cells.flatMap((owner, index) => (owner === card ? [Math.floor(index / idea.cols)] : []));
  return [Math.min(...rows), Math.max(...rows)];
}

const LEAST_ROW = 2 * SMALL; // (a row no shorter than its two corners)
const SOLVE_SLACK = 1e-6;
const getSum = (list: number[]): number => list.reduce((sum, value) => sum + value, 0);

/** Whole-number row heights from real ones: the rows' starts are rounded, so a card over several rows keeps the exact
 *  total it was given. */
function roundRows(rowH: number[], gap: number): number[] {
  let top = 0;
  const starts = rowH.map((size) => {
    const start = top;
    top += size + gap;
    return start;
  });
  return rowH.map((_, row) => Math.round(starts[row + 1] ?? top) - Math.round(starts[row]) - gap);
}

/** x in matrix x = target for a square matrix (elimination with the largest pivot; an unknown with no pivot is 0). */
function getSolvedLines(matrix: number[][], target: number[]): number[] {
  const lines = matrix.map((line, index) => [...line, target[index]]),
    count = lines.length,
    pivotOf: number[] = [];
  let at = 0;
  for (let col = 0; col < count && at < count; col++) {
    let best = at;
    for (let line = at; line < count; line++) if (Math.abs(lines[line][col]) > Math.abs(lines[best][col])) best = line;
    if (Math.abs(lines[best][col]) < SOLVE_SLACK) continue;
    [lines[at], lines[best]] = [lines[best], lines[at]];
    for (let line = 0; line < count; line++) {
      if (line === at) continue;
      const factor = lines[line][col] / lines[at][col];
      for (let cell = col; cell <= count; cell++) lines[line][cell] -= factor * lines[at][cell];
    }
    pivotOf[col] = at++;
  }
  return Array.from({ length: count }, (_, col) =>
    pivotOf[col] === undefined ? 0 : lines[pivotOf[col]][count] / lines[pivotOf[col]][col]
  );
}

/** The row heights at which every card over the given row spans is `height` tall (the phone, B2: one main height).
 *  Rows no such card runs over keep theirs; the others change as little as they can (a card over several rows shares
 *  its change among them). null when no row heights do it (cards that cross each other's rows, say) or a row would be
 *  too short for its corners. */
function getRowsAtHeight(args: {
  rowH: number[];
  gap: number;
  height: number;
  spans: [number, number][];
}): number[] | null {
  const { rowH, gap, height, spans } = args,
    unique = spans.filter(
      (span, index) => spans.findIndex((one) => one[0] === span[0] && one[1] === span[1]) === index
    ),
    sumOver = (row: number[], [first, last]: [number, number]): number => getSum(row.slice(first, last + 1)),
    wants = unique.map(([first, last]) => height - (last - first) * gap),
    gram = unique.map(([first, last]) =>
      unique.map(([from, to]) => Math.max(0, Math.min(last, to) - Math.max(first, from) + 1))
    ),
    shares = getSolvedLines(
      gram,
      unique.map((span, index) => wants[index] - sumOver(rowH, span))
    ),
    moved = rowH.map(
      (size, row) =>
        size + unique.reduce((sum, [first, last], index) => sum + (row >= first && row <= last ? shares[index] : 0), 0)
    ),
    whole = roundRows(moved, gap);
  const isExact = unique.every((span, index) => Math.abs(sumOver(whole, span) - wants[index]) < SOLVE_SLACK);
  return isExact && whole.every((size) => size >= LEAST_ROW) ? whole : null;
}

const getCardId = (card: number): string => `card ${card + 1}`;
const isSamePoint = (first: Point, second: Point): boolean => first[0] === second[0] && first[1] === second[1];

type Room = { idea: Idea; layout: Layout; turns: Turn[] };
const getBig = (sizes: Sizes): number => sizes.big ?? sizes.turn;

/** A leaf's corner on a point: 'big' on its diagonal, 'small' on its other two corners, '' when the card is no leaf
 *  or the point is not its corner. */
function getLeafCorner(idea: Idea, card: number, point: Point): '' | 'big' | 'small' {
  const leaf = (idea.leaves || []).find((one) => getLeafCard(idea, one) === card);
  if (!leaf) return '';
  if (leaf.some((one) => isSamePoint(one, point))) return 'big';
  const [[x1, y1], [x2, y2]] = leaf;
  return isSamePoint(point, [x1, y2]) || isSamePoint(point, [x2, y1]) ? 'small' : '';
}

/** The radius a turning card turns with at a point: a leaf's own corner there, else the board's turning corner. */
function getTurnRadius(idea: Idea, turn: Turn, sizes: Sizes): number {
  const leafCorner = getLeafCorner(idea, turn.turn[1], turn.point);
  if (leafCorner) return leafCorner === 'big' ? getBig(sizes) : SMALL;
  return sizes.turn;
}

/** Whether a card's corner on a point is the big corner a text box's tail curves round. */
const isTailNeighbourAt = (idea: Idea, card: number, point: Point): boolean =>
  (idea.tails || []).some((tail) => isSamePoint(tail[0], point) && getTailCards(idea, tail).neighbour === card);

/** One corner of a card in pixels with its radius: small, a turning corner, an inner corner, a leaf's corner, the
 *  corner a tail curves round, or a board corner. */
function makeCorner(step: Step, card: number, room: Room): Corner {
  const { idea, layout, turns } = room,
    { inward, outward } = step,
    { sizes } = layout,
    isOuter = inward[0] * outward[1] - inward[1] * outward[0] > 0,
    boardCorner = getBoardCorner(idea, step.point),
    turning = turns.find((one) => isSamePoint(one.point, step.point)),
    leafCorner = getLeafCorner(idea, card, step.point);
  // (under a corner circle the card's corner shares the circle's centre and radius, so the bite takes all of it)
  const isCircleCorner = boardCorner >= 0 && idea.circles.some((point) => isSamePoint(point, step.point));
  let r = SMALL;
  if (!isOuter && turning) r = getTurnRadius(idea, turning, sizes) + sizes.gap;
  else if (leafCorner) r = leafCorner === 'big' ? getBig(sizes) : SMALL;
  else if (turning && turning.turn[1] === card) r = sizes.turn;
  else if (isTailNeighbourAt(idea, card, step.point)) r = getBig(sizes);
  else if (isCircleCorner) r = sizes.radius;
  else if (boardCorner >= 0) r = sizes.outer[boardCorner];
  const { x, y } = toPixels(step, layout);
  return { x, y, r, isOuter, inX: inward[0], inY: inward[1], outX: outward[0], outY: outward[1] };
}

const makeSharpCorner = ([x, y]: Point, inward: Point, outward: Point): Corner => ({
  x,
  y,
  r: 0,
  isOuter: inward[0] * outward[1] - inward[1] * outward[0] > 0,
  inX: inward[0],
  inY: inward[1],
  outX: outward[0],
  outY: outward[1]
});
const flip = ([x, y]: Point): Point => [-x, -y];
const move = (from: Point, way: Point, length: number): Point => [from[0] + way[0] * length, from[1] + way[1] * length];

/** A text box's tail where its corner meets the board's edge: the outline runs on along the edge past the gutter and
 *  the neighbour's big corner, in to that corner's centre and back to the gutter, all sharp; the bite (the big corner
 *  plus one gutter, on its centre) then cuts the tail's curve. */
function makeTail(step: Step, room: Room): { corners: Corner[]; bite: { x: number; y: number; r: number } } {
  const { layout, idea } = room,
    { gap } = layout.sizes,
    big = getBig(layout.sizes),
    { x, y } = toPixels(step, layout),
    isSide = step.point[0] === 0 || step.point[0] === idea.cols;
  // (the edge way runs from the text box toward its neighbour; the gutter way runs into the board)
  const isInAlongEdge = isSide ? step.inward[0] === 0 : step.inward[1] === 0,
    edgeWay = isInAlongEdge ? step.inward : flip(step.outward),
    gutterWay = isInAlongEdge ? step.outward : flip(step.inward),
    onEdge = move([x, y], edgeWay, gap + big),
    centre = move(onEdge, gutterWay, big),
    onGutter = move([x, y], gutterWay, big);
  const corners = isInAlongEdge
    ? [
        makeSharpCorner(onEdge, edgeWay, gutterWay),
        makeSharpCorner(centre, gutterWay, flip(edgeWay)),
        makeSharpCorner(onGutter, flip(edgeWay), gutterWay)
      ]
    : [
        makeSharpCorner(onGutter, flip(gutterWay), edgeWay),
        makeSharpCorner(centre, edgeWay, flip(gutterWay)),
        makeSharpCorner(onEdge, flip(gutterWay), flip(edgeWay))
      ];
  return { corners, bite: { x: centre[0], y: centre[1], r: big } };
}

/** A card's concentric partners: the circles that bite it, the cards that turn inside its inner corners, and the
 *  neighbour a text box's tail curves round. */
function getRings(card: number, around: Spot[], room: Room) {
  const { idea, turns } = room,
    { sizes } = room.layout,
    { gap, radius } = sizes,
    big = getBig(sizes);
  return [
    ...around.map((circle) => ({
      with: circle.id,
      r: radius + gap,
      partnerR: radius,
      gutter: gap,
      centre: { x: circle.x, y: circle.y }
    })),
    ...turns
      .filter((one) => one.turn[0] === card)
      .map((one) => {
        const turn = getTurnRadius(idea, one, sizes);
        return { with: getCardId(one.turn[1]), r: turn + gap, partnerR: turn, gutter: gap };
      }),
    ...(idea.tails || [])
      .map((tail) => getTailCards(idea, tail))
      .filter((cards) => cards.card === card)
      .map((cards) => ({ with: getCardId(cards.neighbour), r: big + gap, partnerR: big, gutter: gap }))
  ];
}

const getBounds = (corners: Corner[]) => {
  const xs = corners.map((corner) => corner.x),
    ys = corners.map((corner) => corner.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys)
  };
};

/** One card as a part, or null when one of its corners does not fit. */
function makeCard(card: number, room: Room & { circles: Spot[] }) {
  const { idea, layout, circles } = room,
    { gap, radius } = layout.sizes,
    tailBites: { x: number; y: number; r: number }[] = [];
  const isTailStep = (step: Step): boolean =>
    (idea.tails || []).some((tail) => isSamePoint(tail[0], step.point) && getTailCards(idea, tail).card === card);
  const corners = traceCard(idea, card).flatMap((step) => {
    if (!isTailStep(step)) return [makeCorner(step, card, room)];
    const tail = makeTail(step, room);
    tailBites.push(tail.bite);
    return tail.corners;
  });
  if (!isFitting(corners)) return null;
  const around = circles.filter((circle) => getQuarters(idea, circle.point).includes(card)),
    bites = [...around.map((circle) => ({ x: circle.x, y: circle.y, r: radius })), ...tailBites],
    rings = getRings(card, around, room),
    kind = tailBites.length ? 'tail' : 'bite';
  return {
    id: getCardId(card),
    name: (around.length ? 'bitten ' : '') + getCardName(idea, card),
    rect: getBounds(corners),
    shape: { kind: 'box', outline: corners },
    ...(bites.length ? { cut: { kind, circle: bites[0], gutter: gap }, bites } : {}),
    ...(rings.length ? { concentric: rings[0], rings } : {})
  };
}

/** The board's own corners (upper left, upper right, lower right, lower left): the radius of the card or circle
 *  corner that sits there. */
function getBoardCorners(layout: Layout, parts: any[]): number[] {
  const spots: Point[] = [
    [0, 0],
    [layout.w, 0],
    [layout.w, layout.h],
    [0, layout.h]
  ];
  return spots.map(([x, y]) => {
    for (const part of parts)
      for (const corner of part.shape.outline || [])
        if (corner.x === x && corner.y === y && corner.isOuter) return corner.r;
    return SMALL;
  });
}

const makeDisc = (circle: Spot, radius: number) => ({
  id: circle.id,
  name: 'circle',
  rect: { x: circle.x - radius, y: circle.y - radius, w: 2 * radius, h: 2 * radius },
  shape: { kind: 'circle', d: 2 * radius }
});

/** Where the board sits: its column and row starts and its size. */
function getLayout(idea: Idea, sizes: Sizes): Layout {
  const colX = getStarts(sizes.colW, sizes.gap),
    rowY = getStarts(sizes.rowH, sizes.gap);
  return {
    colX,
    rowY,
    w: colX[idea.cols - 1] + sizes.colW[idea.cols - 1],
    h: rowY[idea.rows - 1] + sizes.rowH[idea.rows - 1],
    sizes
  };
}

/** One idea laid out: the board's size and corners, and its parts; null when a corner does not fit. */
function layOut(idea: Idea, sizes: Sizes) {
  const layout = getLayout(idea, sizes),
    turns: Turn[] = listInnerPoints(idea.rows, idea.cols)
      .map((point: Point) => ({ point, turn: getTurnAt(getQuarters(idea, point)) }))
      .filter((one: any) => one.turn),
    circles: Spot[] = idea.circles.map((point, index) => ({
      id: `circle ${index + 1}`,
      point,
      ...getCircleCentre(idea, point, layout)
    })),
    room = { idea, layout, turns, circles },
    cards = [];
  for (let card = 0; card < new Set(idea.cells).size; card++) {
    const part = makeCard(card, room);
    if (!part) return null;
    cards.push(part);
  }
  const discs = circles.map((circle) => makeDisc(circle, sizes.radius));
  return { w: layout.w, h: layout.h, corners: getBoardCorners(layout, cards), parts: [...cards, ...discs] };
}

if (typeof module !== 'undefined')
  module.exports = { SMALL, CLEAR, getCardRows, getLeastSizes, getRowsAtHeight, layOut };
