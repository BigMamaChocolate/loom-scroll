// caps: none
/* eslint-disable no-magic-numbers, id-length, local/no-vague-names, no-param-reassign --
   raster geometry: x, y, w, h, r are pixels; the 2 px step, the 3 px slack and the 10-cell piece are the gap laws';
   each raster pass writes into the typed arrays it is handed, in place. */
// Tapestry (art): the gap check for a shape group's board. Every part is drawn on a 2 px raster (a card's outline with
// its corners rounded and its bites cleared, a circle as a disc), then the check fails a board where two parts overlap,
// a card is cut in two, two parts sit closer than one gutter (less 3 px) or run long beside each other at a near
// gutter (more than gutter + 3 px, less than two gutters), or an empty hole opens inside the board's own outline.
// It also gives each part its safe area: the largest rectangle at least 32 px inside it.
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/art/look-gap-check.test.js.

type Rect = { x: number; y: number; w: number; h: number };
type Corner = { x: number; y: number; r: number; inX: number; inY: number; outX: number; outY: number };
type Board = { w: number; h: number; gap: number; corners?: number[]; parts: any[] };
type Grid = { cols: number; rows: number; step: number; size: number };
type Spread = { near: Int32Array; d2: Float64Array };
type Point = [number, number];

const STEP = 2;
const SLACK = 3; // (px a gutter may be off from rounding)
const LEAST_PIECE = 10; // (cells: a smaller crumb of a card is rounding, not a second piece)
const NEAR_RUN = 80; // (px two parts may run at a near gutter, as where two corners part)
const SMALL = 28;
const SAFE_INSET = 32;
const EMPTY = -1;

// ---------- the raster (one cell of padding all round, so the board's edge is open) ----------
const makeGrid = (board: Board, step: number): Grid => {
  const cols = Math.ceil(board.w / step) + 2,
    rows = Math.ceil(board.h / step) + 2;
  return { cols, rows, step, size: cols * rows };
};
/** The pixel centre of a cell. */
const getCentreX = (grid: Grid, col: number): number => (col - 1 + 0.5) * grid.step;
const getCentreY = (grid: Grid, row: number): number => (row - 1 + 0.5) * grid.step;
/** The cells whose centres fall in [from, to) along one axis. */
function getSpan(grid: Grid, [from, to]: [number, number], count: number): [number, number] {
  const first = Math.max(0, Math.ceil(from / grid.step - 0.5) + 1),
    last = Math.min(count - 1, Math.ceil(to / grid.step - 0.5));
  return [first, last];
}

type Paint = Rect & { mask: Uint8Array; value: number };

/** Sets (or clears) every cell of a box of pixels where `isWanted` holds for the cell's centre. */
function paintBox(grid: Grid, box: Paint, isWanted: (x: number, y: number) => boolean) {
  const [colFrom, colTo] = getSpan(grid, [box.x, box.x + box.w], grid.cols),
    [rowFrom, rowTo] = getSpan(grid, [box.y, box.y + box.h], grid.rows);
  for (let row = rowFrom; row <= rowTo; row++)
    for (let col = colFrom; col <= colTo; col++)
      if (isWanted(getCentreX(grid, col), getCentreY(grid, row))) box.mask[row * grid.cols + col] = box.value;
}

/** A disc set or cleared: every cell whose centre is closer than r to the centre. */
function paintDisc(grid: Grid, mask: Uint8Array, disc: { x: number; y: number; r: number; value: number }) {
  const { x, y, r, value } = disc;
  paintBox(
    grid,
    { x: x - r, y: y - r, w: 2 * r, h: 2 * r, mask, value },
    (px, py) => (px - x) ** 2 + (py - y) ** 2 < r * r
  );
}

/** A rounded box as an outline (clockwise, all corners convex), for parts drawn with four corner radii. */
function makeBoxOutline(rect: Rect, corners: number[]): Corner[] {
  const { x, y, w, h } = rect,
    most = Math.min(w, h) / 2,
    [topLeft, topRight, lowRight, lowLeft] = corners.map((corner) => Math.min(corner, most));
  return [
    { x, y, r: topLeft, inX: 0, inY: -1, outX: 1, outY: 0 },
    { x: x + w, y, r: topRight, inX: 1, inY: 0, outX: 0, outY: 1 },
    { x: x + w, y: y + h, r: lowRight, inX: 0, inY: 1, outX: -1, outY: 0 },
    { x, y: y + h, r: lowLeft, inX: -1, inY: 0, outX: 0, outY: -1 }
  ];
}

/** The x of every vertical side of an outline a row's centre crosses, sorted. */
function getCrossings(outline: Corner[], y: number): number[] {
  const xs: number[] = [];
  outline.forEach((corner, index) => {
    const next = outline[(index + 1) % outline.length];
    if (corner.x === next.x && y >= Math.min(corner.y, next.y) && y < Math.max(corner.y, next.y)) xs.push(corner.x);
  });
  return xs.sort((first, second) => first - second);
}

/** The outline filled (even-odd, row by row), then each corner rounded: a convex corner clears the cells outside its
 *  radius, an inner corner fills them. */
function paintOutline(grid: Grid, mask: Uint8Array, outline: Corner[]) {
  for (let row = 0; row < grid.rows; row++) {
    const xs = getCrossings(outline, getCentreY(grid, row));
    for (let index = 0; index + 1 < xs.length; index += 2) {
      const [colFrom, colTo] = getSpan(grid, [xs[index], xs[index + 1]], grid.cols);
      for (let col = colFrom; col <= colTo; col++) mask[row * grid.cols + col] = 1;
    }
  }
  for (const corner of outline) {
    const { x, y, r } = corner,
      centreX = x + (corner.outX - corner.inX) * r,
      centreY = y + (corner.outY - corner.inY) * r,
      isOuter = corner.inX * corner.outY - corner.inY * corner.outX > 0,
      box = { x: Math.min(x, centreX), y: Math.min(y, centreY), w: r, h: r, mask, value: isOuter ? 0 : 1 };
    paintBox(grid, box, (px, py) => (px - centreX) ** 2 + (py - centreY) ** 2 > r * r);
  }
}

/** One part as a mask: a disc, or an outline with its bites (each its circle plus one gutter) cleared. */
function paintPart(grid: Grid, part: any, gap: number): Uint8Array {
  const mask = new Uint8Array(grid.size);
  if (part.shape.kind === 'circle') {
    const r = part.shape.d / 2;
    paintDisc(grid, mask, { x: part.rect.x + r, y: part.rect.y + r, r, value: 1 });
    return mask;
  }
  paintOutline(grid, mask, part.shape.outline || makeBoxOutline(part.rect, part.shape.corners || [0, 0, 0, 0]));
  const bites = part.bites || (part.cut?.circle ? [part.cut.circle] : []),
    gutter = part.cut?.gutter ?? gap;
  for (const bite of bites) paintDisc(grid, mask, { x: bite.x, y: bite.y, r: bite.r + gutter, value: 0 });
  return mask;
}

// ---------- the parts on one raster ----------
/** Every part's cells labelled with its index; a fault for each pair that overlaps. */
function placeParts(grid: Grid, board: Board): { labels: Int8Array; masks: Uint8Array[]; faults: string[] } {
  const labels = new Int8Array(grid.size).fill(EMPTY),
    overlaps = new Map<string, number>(),
    masks = board.parts.map((part) => paintPart(grid, part, board.gap));
  masks.forEach((mask, index) => {
    for (let cell = 0; cell < grid.size; cell++) {
      if (!mask[cell]) continue;
      if (labels[cell] !== EMPTY) {
        const pair = `${board.parts[labels[cell]].id} and ${board.parts[index].id}`;
        overlaps.set(pair, (overlaps.get(pair) || 0) + 1);
      } else labels[cell] = index;
    }
  });
  const faults = [...overlaps].map(([pair, count]) => `${pair} overlap (${count * grid.step ** 2} px²)`);
  return { labels, masks, faults };
}

/** The sizes of the pieces of one mask (side by side cells). */
function getPieceSizes(grid: Grid, mask: Uint8Array): number[] {
  const seen = new Uint8Array(grid.size),
    sizes: number[] = [],
    ways = [1, -1, grid.cols, -grid.cols];
  for (let start = 0; start < grid.size; start++) {
    if (!mask[start] || seen[start]) continue;
    const queue = [start];
    seen[start] = 1;
    let count = 0;
    while (queue.length) {
      const cell = queue.pop() as number;
      count++;
      for (const way of ways)
        if (mask[cell + way] && !seen[cell + way]) {
          seen[cell + way] = 1;
          queue.push(cell + way);
        }
    }
    sizes.push(count);
  }
  return sizes;
}

// ---------- nearest seed for every cell (two raster passes that hand on the nearest seed's cell) ----------
// (each pass: column and row steps to the neighbours already visited)
const FORWARD = [-1, 0, -1, -1, 0, -1, 1, -1];
const BACKWARD = [1, 0, 1, 1, 0, 1, -1, 1];
const LEFTWARD = [1, 0];
const RIGHTWARD = [-1, 0];

type Seeds = Spread & { seedCol: Int32Array; seedRow: Int32Array };

/** One cell takes its neighbours' nearest seed where that is nearer than its own. */
function takeNearest(grid: Grid, spread: Seeds, [col, row, ways]: [number, number, number[]]) {
  const cell = row * grid.cols + col;
  if (spread.d2[cell] === 0) return; // (a seed is its own nearest)
  for (let index = 0; index < ways.length; index += 2) {
    const otherCol = col + ways[index],
      otherRow = row + ways[index + 1];
    if (otherCol < 0 || otherRow < 0 || otherCol >= grid.cols || otherRow >= grid.rows) continue;
    const other = otherRow * grid.cols + otherCol;
    if (spread.near[other] < 0) continue;
    const d2 = (spread.seedCol[other] - col) ** 2 + (spread.seedRow[other] - row) ** 2;
    if (d2 < spread.d2[cell]) {
      spread.d2[cell] = d2;
      spread.near[cell] = spread.near[other];
      spread.seedCol[cell] = spread.seedCol[other];
      spread.seedRow[cell] = spread.seedRow[other];
    }
  }
}

/** One row walked one way (rightward or leftward), each cell taking its visited neighbours' nearest seed. */
function walkRow(grid: Grid, spread: Seeds, [row, ways, isLeftward]: [number, number[], boolean]) {
  const at: [number, number, number[]] = [0, row, ways];
  for (let step = 0; step < grid.cols; step++) {
    at[0] = isLeftward ? grid.cols - 1 - step : step;
    takeNearest(grid, spread, at);
  }
}

/** For every cell, its nearest seed cell and the squared distance to it (in cells). */
function spreadNearest(grid: Grid, isSeed: (cell: number) => boolean): Spread {
  const spread = {
    near: new Int32Array(grid.size).fill(-1),
    d2: new Float64Array(grid.size).fill(Infinity),
    seedCol: new Int32Array(grid.size),
    seedRow: new Int32Array(grid.size)
  };
  for (let cell = 0; cell < grid.size; cell++)
    if (isSeed(cell)) {
      spread.near[cell] = cell;
      spread.d2[cell] = 0;
      spread.seedCol[cell] = cell % grid.cols;
      spread.seedRow[cell] = Math.floor(cell / grid.cols);
    }
  for (let row = 0; row < grid.rows; row++) {
    walkRow(grid, spread, [row, FORWARD, false]);
    walkRow(grid, spread, [row, LEFTWARD, true]);
  }
  for (let row = grid.rows - 1; row >= 0; row--) {
    walkRow(grid, spread, [row, BACKWARD, true]);
    walkRow(grid, spread, [row, RIGHTWARD, false]);
  }
  return spread;
}

// ---------- the gutters ----------
/** The gutter between every two parts that face each other: its narrowest and how long it runs at a near gutter. */
function measureGutters(grid: Grid, { labels, spread }: { labels: Int8Array; spread: Spread }, gap: number) {
  const pairs = new Map<string, { least: number; near: Set<number> }>();
  const measure = (cell: number, other: number): void => {
    if (labels[other] !== EMPTY || spread.near[other] < 0) return;
    const first = labels[spread.near[cell]],
      second = labels[spread.near[other]];
    if (first === second) return;
    const width = (Math.sqrt(spread.d2[cell]) + Math.sqrt(spread.d2[other])) * grid.step,
      key = first < second ? `${first},${second}` : `${second},${first}`,
      pair = pairs.get(key) || { least: Infinity, near: new Set<number>() };
    pair.least = Math.min(pair.least, width);
    // (a cell is counted once, so a slanting run is not counted twice)
    if (width > gap + SLACK && width < 2 * gap) pair.near.add(cell);
    pairs.set(key, pair);
  };
  for (let cell = 0; cell < grid.size; cell++) {
    if (labels[cell] !== EMPTY || spread.near[cell] < 0) continue;
    if ((cell + 1) % grid.cols) measure(cell, cell + 1);
    if (cell + grid.cols < grid.size) measure(cell, cell + grid.cols);
  }
  return pairs;
}

/** The most cells in one run of near-gutter cells (touching side by side or corner to corner). */
function getLongestRun(cells: Set<number>, board: Board, step: number): number {
  const cols = Math.ceil(board.w / step) + 2,
    ways = [1, -1, cols, -cols, cols + 1, cols - 1, 1 - cols, -1 - cols],
    seen = new Set<number>();
  let longest = 0;
  for (const start of cells) {
    if (seen.has(start)) continue;
    const queue = [start];
    seen.add(start);
    let count = 0;
    while (queue.length) {
      const cell = queue.pop() as number;
      count++;
      for (const way of ways)
        if (cells.has(cell + way) && !seen.has(cell + way)) {
          seen.add(cell + way);
          queue.push(cell + way);
        }
    }
    longest = Math.max(longest, count);
  }
  return longest;
}

function getGutterFaults(board: Board, pairs: Map<string, { least: number; near: Set<number> }>, step: number) {
  const faults: string[] = [];
  for (const [key, pair] of pairs) {
    const [first, second] = key.split(',').map((index) => board.parts[+index].id),
      run = getLongestRun(pair.near, board, step) * step;
    if (pair.least < board.gap - SLACK)
      faults.push(`${first} and ${second} are ${Math.round(pair.least)} px apart, under the ${board.gap} px gutter`);
    if (run > NEAR_RUN) faults.push(`${first} and ${second} run ${run} px at a near gutter (not ${board.gap} px)`);
  }
  return faults;
}

// ---------- the holes ----------
/** Whether a pixel is inside the board's own outline (its rect with the board's corner radii). */
function isInsideBoard(board: Board, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x > board.w || y > board.h) return false;
  const [topLeft, topRight, lowRight, lowLeft] = board.corners || [0, 0, 0, 0];
  const rounds = [
    { r: topLeft, x: topLeft, y: topLeft },
    { r: topRight, x: board.w - topRight, y: topRight },
    { r: lowRight, x: board.w - lowRight, y: board.h - lowRight },
    { r: lowLeft, x: lowLeft, y: board.h - lowLeft }
  ];
  return rounds.every((round, index) => {
    const isPastX = index === 0 || index === 3 ? x < round.x : x > round.x,
      isPastY = index < 2 ? y < round.y : y > round.y;
    return !(isPastX && isPastY) || (x - round.x) ** 2 + (y - round.y) ** 2 <= round.r ** 2;
  });
}

/** Holes: empty cells far from every part, inside the board, in a blob longer than two gutters and two corners. */
function getHoleFaults(grid: Grid, board: Board, { labels, spread }: { labels: Int8Array; spread: Spread }): string[] {
  const far = new Uint8Array(grid.size),
    farFrom = board.gap / 2 + SLACK;
  for (let cell = 0; cell < grid.size; cell++) {
    const col = cell % grid.cols,
      row = (cell - col) / grid.cols,
      isFar = Math.sqrt(spread.d2[cell]) * grid.step - grid.step / 2 > farFrom;
    if (labels[cell] === EMPTY && isFar && isInsideBoard(board, getCentreX(grid, col), getCentreY(grid, row)))
      far[cell] = 1;
  }
  const longest = 2 * (board.gap + SMALL);
  return getBlobSpans(grid, far)
    .filter((span) => span > longest)
    .map((span) => `a hole ${span} px across inside the board`);
}

/** How far across (px, the longer side of its bounds) each blob of a mask runs. */
function getBlobSpans(grid: Grid, mask: Uint8Array): number[] {
  const seen = new Uint8Array(grid.size),
    spans: number[] = [];
  for (let start = 0; start < grid.size; start++) {
    if (!mask[start] || seen[start]) continue;
    const queue = [start],
      bounds = { left: Infinity, right: -Infinity, top: Infinity, low: -Infinity };
    seen[start] = 1;
    while (queue.length) {
      const cell = queue.pop() as number,
        col = cell % grid.cols,
        row = (cell - col) / grid.cols;
      Object.assign(bounds, {
        left: Math.min(bounds.left, col),
        right: Math.max(bounds.right, col),
        top: Math.min(bounds.top, row),
        low: Math.max(bounds.low, row)
      });
      for (const way of [1, -1, grid.cols, -grid.cols])
        if (mask[cell + way] && !seen[cell + way]) {
          seen[cell + way] = 1;
          queue.push(cell + way);
        }
    }
    spans.push((Math.max(bounds.right - bounds.left, bounds.low - bounds.top) + 1) * grid.step);
  }
  return spans;
}

// ---------- the safe areas ----------
type Span = { left: number; right: number; top: number; low: number };

/** The largest rectangle of cells inside `span` where `isIn` holds (row by row, the tallest bars under a skyline). */
function getLargestRect(grid: Grid, span: Span, isIn: (cell: number) => boolean) {
  const width = span.right - span.left + 1,
    heights = new Array(width).fill(0);
  let best = { col: 0, row: 0, w: 0, h: 0 };
  for (let row = span.top; row <= span.low; row++) {
    for (let at = 0; at < width; at++) heights[at] = isIn(row * grid.cols + span.left + at) ? heights[at] + 1 : 0;
    const stack: number[] = [];
    for (let at = 0; at <= width; at++) {
      const height = at < width ? heights[at] : 0;
      while (stack.length && heights[stack[stack.length - 1]] >= height) {
        const top = stack.pop() as number,
          from = stack.length ? stack[stack.length - 1] + 1 : 0,
          area = heights[top] * (at - from);
        if (area > best.w * best.h)
          best = { col: span.left + from, row: row - heights[top] + 1, w: at - from, h: heights[top] };
      }
      stack.push(at);
    }
  }
  return best;
}

/** The cells each label spans (its bounds on the raster). */
function getLabelSpans(grid: Grid, labels: Int8Array, count: number): Span[] {
  const spans = Array.from({ length: count }, () => ({ left: grid.cols, right: -1, top: grid.rows, low: -1 }));
  for (let cell = 0; cell < grid.size; cell++) {
    if (labels[cell] === EMPTY) continue;
    const span = spans[labels[cell]],
      col = cell % grid.cols,
      row = (cell - col) / grid.cols;
    span.left = Math.min(span.left, col);
    span.right = Math.max(span.right, col);
    span.top = Math.min(span.top, row);
    span.low = Math.max(span.low, row);
  }
  return spans;
}

/** Each part's safe area: the largest rectangle whose cells are all at least 32 px inside the part. */
function getSafeAreas(grid: Grid, board: Board, labels: Int8Array): Record<string, Rect> {
  const inside = spreadNearest(grid, (cell) => labels[cell] === EMPTY),
    least = SAFE_INSET + grid.step / 2,
    spans = getLabelSpans(grid, labels, board.parts.length),
    safe: Record<string, Rect> = {};
  board.parts.forEach((part, index) => {
    const isIn = (cell: number): boolean => labels[cell] === index && Math.sqrt(inside.d2[cell]) * grid.step >= least,
      best = spans[index].right < 0 ? { col: 0, row: 0, w: 0, h: 0 } : getLargestRect(grid, spans[index], isIn);
    safe[part.id] = best.w
      ? {
          x: getCentreX(grid, best.col),
          y: getCentreY(grid, best.row),
          w: (best.w - 1) * grid.step,
          h: (best.h - 1) * grid.step
        }
      : { x: 0, y: 0, w: 0, h: 0 };
  });
  return safe;
}

/** The foot of the circle bitten out of a part's top left corner (px down the board), or null when it has none: a bite
 *  whose centre is inside the part, in its upper left quarter, with its gutter. */
function getCornerBiteFoot(part: any, gap: number): number | null {
  const { rect } = part,
    bite = (part.bites || [])[0];
  if (!bite || part.shape.kind === 'circle') return null;
  const isCorner = bite.x > rect.x && bite.y > rect.y && bite.x < rect.x + rect.w / 2 && bite.y < rect.y + rect.h / 2;
  return isCorner ? bite.y + bite.r + (part.cut?.gutter ?? gap) : null;
}

/** For a part with a circle bitten out of its top left corner whose safe area runs beside the circle (its top above the
 *  circle's foot), the largest rectangle that sits wholly below the circle: the words' place, the full width of the
 *  card. Nothing for any other part (its safe area is where its words go). */
function getWordsAreas(grid: Grid, board: Board, parts: { labels: Int8Array; safe: Record<string, Rect> }) {
  const words: Record<string, Rect> = {},
    feet = board.parts.map((part) => getCornerBiteFoot(part, board.gap)),
    isWanted = (index: number): boolean => {
      const safe = parts.safe[board.parts[index].id];
      return feet[index] !== null && safe.w > 0 && safe.y < (feet[index] as number);
    };
  if (!board.parts.some((_, index) => isWanted(index))) return words;
  const inside = spreadNearest(grid, (cell) => parts.labels[cell] === EMPTY),
    least = SAFE_INSET + grid.step / 2,
    spans = getLabelSpans(grid, parts.labels, board.parts.length);
  board.parts.forEach((part, index) => {
    const foot = feet[index] as number;
    if (!isWanted(index) || spans[index].right < 0) return;
    const firstRow = Math.ceil(foot / grid.step - 0.5) + 1,
      span = { ...spans[index], top: Math.max(spans[index].top, firstRow) },
      isIn = (cell: number): boolean => parts.labels[cell] === index && Math.sqrt(inside.d2[cell]) * grid.step >= least,
      best = getLargestRect(grid, span, isIn);
    if (best.w)
      words[part.id] = {
        x: getCentreX(grid, best.col),
        y: getCentreY(grid, best.row),
        w: (best.w - 1) * grid.step,
        h: (best.h - 1) * grid.step
      };
  });
  return words;
}

/** The gap check of one board: its faults (empty when it keeps the gap laws), each part's safe area and, for a part
 *  with a circle in its top left corner on the desktop, `words` (the room below the circle). */
function checkGaps(board: Board, { step = STEP }: { step?: number } = {}) {
  const grid = makeGrid(board, step),
    { labels, masks, faults } = placeParts(grid, board);
  masks.forEach((mask, index) => {
    const pieces = getPieceSizes(grid, mask).filter((size) => size >= LEAST_PIECE).length;
    if (pieces > 1) faults.push(`${board.parts[index].id} is cut in ${pieces} pieces`);
  });
  const outside = spreadNearest(grid, (cell) => labels[cell] !== EMPTY);
  faults.push(...getGutterFaults(board, measureGutters(grid, { labels, spread: outside }, board.gap), step));
  faults.push(...getHoleFaults(grid, board, { labels, spread: outside }));
  const safe = getSafeAreas(grid, board, labels);
  for (const part of board.parts) if (!safe[part.id].w) faults.push(`${part.id} has no safe area`);
  const words =
    (board as { platform?: string }).platform === 'phone' ? {} : getWordsAreas(grid, board, { labels, safe });
  return { faults, safe, words };
}

if (typeof module !== 'undefined') module.exports = { STEP, SAFE_INSET, checkGaps, isInsideBoard };
