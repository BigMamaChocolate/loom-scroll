// caps: none
// Tapestry (art): Look 2 card shapes as the renderer asks for them: corner sets, the clip paths (as functions of width
// and height), the bite mask, the seven interlocks and the phone shapes. Every shape is a recipe of five primitives
// (look-shape-recipes.ts, drawn by look-primitives.ts); this file keeps the names the rows call. Pure: no Obsidian,
// no DOM. Tested in Node: tapestry/test/art/look-shapes.test.js and look-shape-recipes.test.js.

type Rect = { x: number; y: number; w: number; h: number };
type Bite = { x: number; y: number; r: number };
type InterlockSize = {
  w: number;
  h: number;
  cardW?: number;
  count?: number;
  maxCircle?: number;
  notchX?: number;
  notchY?: number;
  upperH?: number;
  isColumnFilled?: boolean;
  bottomCorner?: number;
};

const { LOOK_GUTTER, LOOK_CORNERS } = require('./look-tokens.ts');
const { formatNumber, getRadii, getBiteMask, drawPart, drawPath } = require('./look-primitives.ts');
const { getShapeRecipe, PHONE_GAP } = require('./look-shape-recipes.ts');
const LOOK_INTERLOCKS = ['horn', 'foot', 'turn', 'porthole', 'bubble', 'boxes', 'windows'] as const;
type LookInterlockName = (typeof LOOK_INTERLOCKS)[number];

// ---------- the clip paths ----------
type ClipSize = { w: number; h: number; archRadius?: number; notchX?: number; notchY?: number; flatH?: number };
const getLonePath = (name: string, size: ClipSize): string => drawPath(getShapeRecipe(name, size).parts[0]);

/** Next meeting: a card whose lower right is bitten by a big circle (the horn). Board: 520 x 343. */
const getNextPath = (width: number, height: number, flatH?: number): string =>
  getLonePath('next', { w: width, h: height, flatH });

/** Best guess: a tall card whose two feet run down beside a circle and end in points at its middle.
 *  Board: 300 x 520. */
const getGuessPath = (width: number, height: number, archRadius?: number): string =>
  getLonePath('guess', { w: width, h: height, archRadius });

/** Contradictions: an L, its top right cut away for a small card (the turn). Board: 620 x 640. The notch starts at
 *  `notchX` when the small card stands on a gutter line (rule 68), else at the board's share of the width. */
const getLPath = (width: number, height: number, notch: { notchX?: number; notchY?: number } = {}): string =>
  getLonePath('l', { w: width, h: height, notchX: notch.notchX, notchY: notch.notchY });

/** Verbal: a bubble whose lower right flares out over the card under it. Board: 920 x 295. */
const getVerbalPath = (width: number, height: number): string => getLonePath('verbal', { w: width, h: height });

/** The hairline frame 16 px inside a picture that has a bite: it curves round the bite concentrically
 *  (the bite's radius + 16). Board: 440 x 640, bite 220, 700, 130. (Line art, not a card shape.) */
const FRAME_INSET = 16; // the frame's gap to the picture's edge (the Feed board's number)
const FRAME_CORNER_START = 30; // where a frame corner starts, from the edge
const FRAME_CORNER_RADIUS = 14;
function getFramePath(width: number, height: number, bite?: Bite): string {
  const edge = height - FRAME_INSET,
    inset = FRAME_INSET,
    start = FRAME_CORNER_START,
    corner = `A${FRAME_CORNER_RADIUS} ${FRAME_CORNER_RADIUS} 0 0 1`,
    fmt = formatNumber;
  // (no bite, the hero's picture window: the bottom edge runs straight)
  let bottom = '';
  if (bite) {
    const frameRadius = bite.r + inset,
      drop = bite.y - edge,
      reach = Math.sqrt(frameRadius * frameRadius - drop * drop),
      arc = `A${fmt(frameRadius)} ${fmt(frameRadius)} 0 0 0`;
    bottom = `H${fmt(bite.x + reach)}${arc} ${fmt(bite.x - reach)} ${fmt(edge)}`;
  }
  return [
    `M${start} ${inset}H${fmt(width - start)}${corner} ${fmt(width - inset)} ${start}V${fmt(height - start)}`,
    `${corner} ${fmt(width - start)} ${fmt(edge)}`,
    bottom,
    `H${start}${corner} ${inset} ${fmt(height - start)}V${start}${corner} ${start} ${inset}Z`
  ].join('');
}

const CLIP_PATHS = { next: getNextPath, guess: getGuessPath, l: getLPath, verbal: getVerbalPath };

/** The clip path a part asks for, at its own size. */
function getClipPath(clip: keyof typeof CLIP_PATHS, size: ClipSize): string {
  if (clip === 'guess') return getGuessPath(size.w, size.h, size.archRadius);
  if (clip === 'l') return getLPath(size.w, size.h, size);
  if (clip === 'next') return getNextPath(size.w, size.h, size.flatH);
  return CLIP_PATHS[clip](size.w, size.h);
}

/** What a part's clip needs besides its size: the arch radius of a 'guess', the notch start of an 'l'. */
const getClipFacts = (part: { archRadius?: number; notchX?: number; notchY?: number; flatH?: number }) => ({
  archRadius: part.archRadius,
  flatH: part.flatH,
  notchX: part.notchX,
  notchY: part.notchY
});

// ---------- the seven interlocks ----------
/** The parts of one interlock at a size. Throws on a name that is not one of the seven. */
function getInterlock(name: LookInterlockName, size: InterlockSize) {
  if (!LOOK_INTERLOCKS.includes(name)) throw new Error(`Unknown Look 2 interlock: ${name}`);
  return { name, parts: getShapeRecipe(name, size).parts.map(drawPart) };
}

// ---------- the phone shapes ----------
type PhonePiece = { rect: Rect; path: string };
const getPiece = (part: { rect: Rect }): PhonePiece => ({ rect: part.rect, path: drawPath(part, ',') });

/** Horn (the phone version of the desktop Bubble): upper card 0-214 (its foot reaches 275.4), lower 242-442 (412
 *  when the partner is empty); the upper's tail runs round the lower's 120 corner on a 148 ring. */
function getPhoneHorn(width: number, options: { isEmpty?: boolean; lowerH?: number; upperH?: number } = {}) {
  const recipe = getShapeRecipe('phoneHorn', { w: width, h: 0, ...options }),
    [upper, lower] = recipe.parts,
    { h, corner, ring, centre } = recipe.facts;
  return { h, corner, ring, centre, upper: getPiece(upper), lower: getPiece(lower) };
}

if (typeof module !== 'undefined') {
  module.exports = {
    getPhoneHorn,
    PHONE_GAP,
    LOOK_CORNERS,
    LOOK_GUTTER,
    LOOK_INTERLOCKS,
    getBiteMask,
    getClipFacts,
    getClipPath,
    getFramePath,
    getGuessPath,
    getInterlock,
    getLPath,
    getNextPath,
    getRadii,
    getVerbalPath
  };
}
