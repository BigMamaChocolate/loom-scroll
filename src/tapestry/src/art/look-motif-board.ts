// caps: none
// Tapestry (art): a Motif of the approved catalog (look-catalog.ts) laid out at a width (design law 67, the Runner).
// On the desktop at a width the columns take the shared gutter lines and the rows are evened and capped (rule 68,
// look-motif-aligned-sizes.ts); the first size the layout and checks accept wins, else the catalog's own sizes. Else
// (the phone, no width) the columns share the width with fixed gutters: each keeps what its circles need and the rest
// of the width is shared in the board's proportions; row heights, corners and circles keep their catalog sizes. A
// board is given only when it keeps the shape rules (look-shape-rules.ts) and the gap check (look-gap-check.ts); else
// null, and the Runner draws plain boxes (rule 62). Each part comes with its outline as an svg path and its bites
// (circles cut out of it), both from the part's own top left, and whether it is a card part (no circle, room for a
// title and two lines).
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/art/look-motif-board.test.js.
const { CATALOG } = require('./look-catalog.ts');
const { getCardRows, getLeastSizes, getRowsAtHeight, layOut } = require('./look-motif-layout.ts');
const { checkGaps } = require('./look-gap-check.ts');
const { getGap, getShapeFaults } = require('./look-shape-rules.ts');
const { getPhoneParts, mirrorRect } = require('./look-motif-phone.ts');
const { getAlignedSizes } = require('./look-motif-aligned-sizes.ts');
const { getPartShape } = require('../home/home-card-language.ts');
const { getKnownMainH } = require('../home/home-phone-main-card-rules.ts');

type Platform = 'desktop' | 'phone';
/** Column widths and row heights a layout is given instead of the catalog's. */
type Sizes = { colW: number[]; rowH: number[] };
/** How a board is laid out: at a width, its rows stretched by `grow`, its own sizes, and (the phone, B2) the one main
 *  height every card part is given. */
type Stretch = { width?: number; grow: number; sizes?: Sizes; mainH?: number };
type Rect = { x: number; y: number; w: number; h: number };
type Hole = { x: number; y: number; r: number };
type MotifPart = {
  id: string;
  name: string;
  kind: string;
  rect: Rect;
  isCircle: boolean;
  isCard: boolean;
  /** the outline from the part's top left ('' for a circle) */
  path: string;
  /** the circles cut out of it (each bite plus one gutter), from the part's top left */
  holes: Hole[];
  safe: Rect;
  /** desktop, a card with a circle in its top left corner whose safe area runs beside the circle: the room below the
   *  circle, where its words go (absent for any other part) */
  words?: Rect;
  /** the radius at each corner of its rect (upper left, upper right, lower right, lower left); 0 where no corner of
   *  the outline sits there */
  corners: number[];
  /** the outline's corners in board coordinates, and whether the board was mirrored (the phone redraws the outline
   *  with fewer curves: home-phone-motif-assign.ts getFacingOutline); absent for a circle */
  outline?: any[];
  isMirrored?: boolean;
};
type LaidMotif = { key: string; platform: Platform; w: number; h: number; gap: number; parts: MotifPart[] };

/** The room a title and two lines of text need (a part with less is no card part). */
const TEXT_ROOM = { w: 120, h: 72 };
const DECIMALS = 10;
const HALF = 2;
const CORNER_COUNT = 4;
const TEXT_BOX_NAME = 'text box';
const CARD_ID = 'card ';

const BY_KEY = new Map(CATALOG.map((motif: any) => [motif.key, motif]));
const laid = new Map<string, LaidMotif | null>();
// (what a later launch can take back: laid-boards-store.ts keeps the boards of the widths used last)
const MEMO_FIELDS = 4; // (key, platform, width, grow: a memo slot with tried sizes has a fifth)
const WIDTH_FIELD = 2;
const widthUse = new Map<string, number>();
let useCount = 0;
let isUnsaved = false;

const toNumber = (value: number): string => String(Math.round(value * DECIMALS) / DECIMALS);
const getSum = (list: number[]): number => list.reduce((sum, value) => sum + value, 0);

/** A card's outline as a path from (left, top): a line to each corner's start, an arc to its end (inner corners
 *  sweep the other way). */
function writeOutline(outline: any[], origin: { left: number; top: number; isMirrored?: boolean }): string {
  const { left, top, isMirrored = false } = origin;
  const getStart = (corner: any) => [corner.x - corner.inX * corner.r - left, corner.y - corner.inY * corner.r - top],
    getEnd = (corner: any) => [corner.x + corner.outX * corner.r - left, corner.y + corner.outY * corner.r - top],
    last = getEnd(outline[outline.length - 1]),
    steps = [`M${toNumber(last[0])} ${toNumber(last[1])}`];
  for (const corner of outline) {
    const [startX, startY] = getStart(corner),
      [endX, endY] = getEnd(corner),
      sweep = corner.isOuter !== isMirrored ? 1 : 0;
    steps.push(`L${toNumber(startX)} ${toNumber(startY)}`);
    if (corner.r)
      steps.push(`A${toNumber(corner.r)} ${toNumber(corner.r)} 0 0 ${sweep} ${toNumber(endX)} ${toNumber(endY)}`);
  }
  return `${steps.join('')}Z`;
}

/** The column widths at a width: each keeps its least, the rest is shared in the board's proportions; null if the
 *  least does not fit. */
function shareWidth(colW: number[], least: number[], room: number): number[] | null {
  const floor = colW.map((size, index) => Math.min(size, least[index] ?? 0)),
    spare = room - getSum(floor),
    natural = getSum(colW) - getSum(floor);
  if (spare < 0 || natural <= 0) return null;
  const widths = colW.map((size, index) => floor[index] + Math.floor(((size - floor[index]) * spare) / natural));
  widths[widths.length - 1] += room - getSum(widths);
  return widths.every((size, index) => size >= (least[index] ?? 0)) ? widths : null;
}

const isRoomy = (safe: Rect | undefined): boolean => !!safe && safe.w >= TEXT_ROOM.w && safe.h >= TEXT_ROOM.h;

/** The radius at each corner of a part's rect: a circle's half, else the outline's corner there (0 for none). */
function getRectCorners(part: any): number[] {
  const { x: left, y: top, w: width, h: height } = part.rect;
  if (part.shape.kind === 'circle') return Array(CORNER_COUNT).fill(width / HALF);
  return [
    [left, top],
    [left + width, top],
    [left + width, top + height],
    [left, top + height]
  ].map(([cornerX, cornerY]) => part.shape.outline.find((one: any) => one.x === cornerX && one.y === cornerY)?.r ?? 0);
}

/** A laid-out part with its path, holes, safe area and whether it can hold a card. */
function toMotifPart(
  part: any,
  kind: string,
  room: { safe: Rect; words?: Rect; gap: number; isMirrored?: boolean }
): MotifPart {
  const { rect } = part,
    isCircle = part.shape.kind === 'circle';
  return {
    ...(room.words && isRoomy(room.words) ? { words: room.words } : {}),
    id: part.id,
    name: part.name,
    kind,
    rect,
    isCircle,
    isCard: !isCircle && isRoomy(room.safe),
    path: isCircle ? '' : writeOutline(part.shape.outline, { left: rect.x, top: rect.y, isMirrored: room.isMirrored }),
    holes: (part.bites || []).map((bite: Hole) => ({ x: bite.x - rect.x, y: bite.y - rect.y, r: bite.r + room.gap })),
    safe: room.safe,
    corners: getRectCorners(part),
    ...(isCircle ? {} : { outline: part.shape.outline, isMirrored: !!room.isMirrored })
  };
}

/** The kind a part is laid out with: a desktop picture part that comes out wide (CL2, width / height 1.6 or more) is
 *  words on a tone, whichever sizes the layout took; the catalog's own kinds stay as approved (rule 67). */
const getPartKind = (kind: string, rect: Rect, platform: Platform): string =>
  kind === 'picture' && platform === 'desktop' && getPartShape(rect) === 'wide' ? 'information' : kind;

/** One Motif laid out on a platform at a width (its catalog width when none is given); null when the Motif has no
 *  board there, the width cannot hold it or it breaks a rule. Laid out once per key, platform and width. The phone's
 *  board at a width is laid out at the main height the feed measured (B2); with no width it is the catalog's own sizes,
 *  which the Pattern reads to choose a Motif. */
function getMotifBoard(key: string, platform: Platform, width?: number): LaidMotif | null {
  const mainH = platform === 'phone' && width !== undefined ? getKnownMainH() : undefined;
  return getStretchedBoard(key, platform, mainH ? { width, grow: 1, mainH } : { width, grow: 1 });
}

/** The same, its rows stretched by `grow` (1 keeps the catalog's heights): a phone card whose words need more room than
 *  its shape has. */
function getStretchedBoard(key: string, platform: Platform, stretch: Stretch): LaidMotif | null {
  const memo = getMemoKey(key, platform, stretch);
  recordWidthUse(stretch);
  if (!laid.has(memo)) {
    laid.set(memo, makeMotifBoard(key, platform, stretch));
    if (!stretch.sizes) isUnsaved = true;
  }
  return laid.get(memo) as LaidMotif | null;
}

/** Remember that a width is in use now (the widths a store keeps are the ones used last). */
function recordWidthUse(stretch: Pick<Stretch, 'width' | 'sizes'>): void {
  if (stretch.sizes) return;
  widthUse.set(String(stretch.width ?? ''), ++useCount);
}

/** The memo slot of a layout: its key, platform, width, stretch and (when given) its own column and row sizes. */
const getMemoKey = (key: string, platform: Platform, stretch: Stretch): string =>
  [
    key,
    platform,
    stretch.width ?? '',
    stretch.grow,
    ...(stretch.sizes ? [JSON.stringify(stretch.sizes)] : []),
    ...(stretch.mainH ? ['main ' + stretch.mainH] : [])
  ].join('|');

/** Whether the board of this key, platform, width and stretch is laid out already (asking costs nothing). */
function isBoardLaid(key: string, platform: Platform, stretch: Pick<Stretch, 'width' | 'grow' | 'mainH'>): boolean {
  recordWidthUse(stretch);
  return laid.has(getMemoKey(key, platform, stretch));
}

/** The memo's boards that have no tried sizes of their own (those are the ones a later launch asks for), the widths
 *  used longest ago first. */
function listLaidBoards(): { memo: string; board: LaidMotif | null }[] {
  const entries = [...laid.entries()]
    .filter(([memo]) => memo.split('|').length === MEMO_FIELDS)
    .map(([memo, board]) => ({ memo, board }));
  const getUse = (entry: { memo: string }): number => widthUse.get(entry.memo.split('|')[WIDTH_FIELD]) ?? 0;
  return entries.sort((one, other) => getUse(one) - getUse(other));
}

/** Take boards laid out by an earlier launch as laid; one this memo has laid already stays. Returns how many were
 *  taken. They count as saved: only a board laid after this is news to a store. */
function importLaidBoards(entries: { memo: string; board: LaidMotif | null }[]): number {
  let taken = 0;
  for (const entry of entries) {
    if (laid.has(entry.memo)) continue;
    laid.set(entry.memo, entry.board);
    widthUse.set(entry.memo.split('|')[WIDTH_FIELD], ++useCount);
    taken++;
  }
  return taken;
}

/** Whether a board has been laid out since the last import or save (so a store has something new to keep). */
const hasUnsavedBoards = (): boolean => isUnsaved;

const markBoardsSaved = (): void => {
  isUnsaved = false;
};

/** A desktop Motif at a width: the first of the sizes on the shared gutter lines (rule 68) that the layout and its
 *  checks accept; the catalog's own sizes when none is (the catalog stays frozen: rule 67). */
function makeMotifBoard(key: string, platform: Platform, stretch: Stretch): LaidMotif | null {
  const { width, grow } = stretch,
    source = BY_KEY.get(key)?.[platform];
  if (source && !stretch.sizes && platform === 'desktop' && width !== undefined && grow === 1)
    for (const tried of getAlignedSizes(source.colW, source.rowH, width)) {
      const board = getStretchedBoard(key, platform, { width, grow, sizes: { colW: tried.colW, rowH: tried.rowH } });
      if (board) return board;
    }
  return layMotifBoard(key, platform, stretch);
}

/** A board's row heights: the catalog's, stretched by `grow`. On the phone with a main height (B2: "All non text box
 *  shaped cards on mobile need to be the same exact height."): the rows at which every card part with room for words,
 *  but not the text box, is that height (the catalog's own boards say which parts those are; the gaps, corners and
 *  curves stay); null when no rows do it. A stretch is then not asked for: the height is the main one. */
function getRowHeights(
  key: string,
  platform: Platform,
  stretch: Pick<Stretch, 'width' | 'grow' | 'mainH'>
): number[] | null {
  const { width, grow, mainH } = stretch,
    source = BY_KEY.get(key)?.[platform];
  if (!mainH || platform !== 'phone') return source.rowH.map((size: number) => Math.round(size * grow));
  const base = getStretchedBoard(key, platform, { width, grow: 1 });
  if (!base) return null;
  const idea = { ...source.grid, cells: source.grid.cells.split('').map(Number) },
    spans = base.parts
      .filter((part) => part.isCard && !part.isCircle && !part.name.endsWith(TEXT_BOX_NAME))
      .map((part) => getCardRows(idea, Number(part.id.slice(CARD_ID.length)) - 1));
  return getRowsAtHeight({ rowH: source.rowH, gap: getGap(platform), height: mainH, spans });
}

/** A board's column widths: the given sizes when they hold the circles, else the catalog's shared out across the width
 *  (or as they are with no width); null when the width cannot hold them. */
function getColumnWidths(source: any, shape: { grid: any; gap: number }, stretch: Stretch): number[] | null {
  const { grid, gap } = shape,
    { width, sizes } = stretch,
    least = getLeastSizes(grid, source.radius, gap).colW;
  if (sizes) return sizes.colW.every((size, index) => size >= (least[index] ?? 0)) ? sizes.colW : null;
  return width === undefined ? source.colW : shareWidth(source.colW, least, width - (grid.cols - 1) * gap);
}

function layMotifBoard(key: string, platform: Platform, stretch: Stretch): LaidMotif | null {
  const { width, grow, sizes, mainH } = stretch;
  const source = BY_KEY.get(key)?.[platform];
  if (!source) return null;
  const gap = getGap(platform),
    grid = { ...source.grid, cells: source.grid.cells.split('').map(Number) },
    colW = getColumnWidths(source, { grid, gap }, stretch);
  if (!colW) return null;
  const { radius, turn, big, outer } = source,
    rowH = sizes ? sizes.rowH : getRowHeights(key, platform, { width, grow, mainH });
  if (!rowH) return null;
  const board = layOut(grid, { colW, rowH, gap, radius, turn, big, outer });
  if (!board) return null;
  const checked = { platform, gap, diameter: radius * HALF, ...board },
    gaps = checkGaps(checked);
  checked.parts = checked.parts.map((part: any) => ({
    ...part,
    safe: { desktop: gaps.safe[part.id], phone: gaps.safe[part.id] }
  }));
  if (gaps.faults.length || getShapeFaults(checked).length) return null;
  // (the phone: curves face right and a text box's foot is square: look-motif-phone.ts)
  const { parts: placed, isMirrored } =
    platform === 'phone' ? getPhoneParts(board.parts, board.w) : { parts: board.parts, isMirrored: false };
  const parts = placed.map((part: any, index: number) => {
    const safe = gaps.safe[board.parts[index].id];
    return toMotifPart(part, getPartKind(source.kinds[index], part.rect, platform), {
      safe: isMirrored && safe ? mirrorRect(safe, board.w) : safe,
      words: gaps.words[board.parts[index].id],
      gap,
      isMirrored
    });
  });
  return { key, platform, w: board.w, h: board.h, gap, parts };
}

/** How many card parts a Motif has on a platform at its catalog size (0 when it has no board there). */
const countCardParts = (key: string, platform: Platform): number =>
  getMotifBoard(key, platform)?.parts.filter((part) => part.isCard).length ?? 0;

/** The card parts a tide may leave as tiles on a Motif: 1, or the catalog's spare (384 has 2). */
const getSpareParts = (key: string): number => (BY_KEY.get(key) as any)?.spare ?? 1;

/** Every catalog key. */
const listMotifKeys = (): string[] => CATALOG.map((motif: any) => motif.key);

if (typeof module !== 'undefined')
  module.exports = {
    TEXT_ROOM,
    countCardParts,
    getMotifBoard,
    getSpareParts,
    getStretchedBoard,
    hasUnsavedBoards,
    importLaidBoards,
    isBoardLaid,
    listLaidBoards,
    listMotifKeys,
    markBoardsSaved,
    writeOutline
  };
