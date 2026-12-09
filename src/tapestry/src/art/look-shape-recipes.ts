// caps: none
// (the Feed board's geometry: board sizes, fractions of them and fixed-pixel radii are the design pack's numbers, named
// below)
// Tapestry (art): the 14 Look shapes as recipes (the phone's pokeball is gone: the user, 2026-11-07): each is a list
// of parts made of the five primitives
// (look-primitives.ts: box, circle, bite, arch, tail). A part says its rect (board pixels, or a fraction of the
// board), its cut, and which neighbour it is concentric with (its curve is the neighbour's plus one gutter). The
// numbers are the Feed board's (design-pack/look2/make-look.js) and the phone's round 7 mock. Pure: no Obsidian, no
// DOM. Tested in Node: tapestry/test/art/look-shape-recipes.test.js (every shape draws as the hand-drawn one did).

const { LOOK_GUTTER, LOOK_CORNERS, COVER_CORNERS } = require('./look-tokens.ts');
const { toExact, withSafe, drawPart, drawPath } = require('./look-primitives.ts');

type Rect = { x: number; y: number; w: number; h: number };
type Size = {
  w: number;
  h: number;
  archRadius?: number;
  cardW?: number;
  count?: number;
  maxCircle?: number;
  /** Foot: the circle takes the whole column, odd width or even (rule 68); else an even circle, a whole-pixel radius */
  isColumnFilled?: boolean;
  /** Foot: the circle is an arch: its two lower corners take this radius (left out: a full circle) */
  bottomCorner?: number;
  isEmpty?: boolean;
  lowerH?: number;
  upperH?: number;
  /** Horn: how far the upper card's flat foot reaches, px from the top (default: 230 / 343 of `upperH`) */
  flatH?: number;
  hasLower?: boolean;
  /** Turn: where the notch starts, px from the left edge (default: 260 / 620 of the width) */
  notchX?: number;
  /** Turn: how far down the notch reaches, px from the top (default: 290 / 640 of the height) */
  notchY?: number;
};
type Recipe = {
  name: string;
  platform: 'desktop' | 'phone';
  board: Size;
  parts: any[];
  /** what the phone shapes also hand back (their height, centres and radii) */
  facts?: Record<string, unknown>;
};

const LOOK_SHAPES = ['next', 'guess', 'l', 'verbal', 'horn', 'foot', 'turn', 'porthole', 'bubble', 'boxes', 'windows'];
LOOK_SHAPES.push('phoneHorn', 'phoneStep', 'phoneArch');

const makeBox = (corners: number[]) => ({ kind: 'box', corners });
const makeCircle = (diameter: number, bottom?: number) => ({ kind: 'circle', d: diameter, bottom });
const BOX_W = 280;
const BOX_MIN_W = 200;
// the Feed board's numbers, named (px at the board's own size unless it says otherwise)
const HALF = 2;
const SQUARED = 2;
const CORNER = 28;
const NEXT_BOARD_W = 520;
const NEXT_BOARD_H = 343;
const NEXT_BITE = 200;
const NEXT_LONE_NEST = 180;
const NEXT_FLAT = 230;
const NEXT_BITE_SQUARED = 0.81;
const ARCH_SIDE_GAP = 10;
const L_BOARD_W = 620;
const L_BOARD_H = 640;
const L_NOTCH_X = 260;
const L_NOTCH_Y = 290;
const VERBAL_BOARD_W = 920;
const VERBAL_FOOT = 35;
const VERBAL_ARC_H = 72;
const VERBAL_ARC_W = 140;
const VERBAL_REACH = 120;
const HORN_BOARD_H = 640;
const HORN_LOWER_CORNER = 140;
const TURN_CARD_CORNER = 60;
const PORTHOLE_CARD_GAP = 180;
const PORTHOLE_OVERLAP = 40;
const PORTHOLE_CORNER = 90;
const BUBBLE_TOP_H = 295;
const BUBBLE_LOWER_Y = 280;
const BOXES_DEFAULT_COUNT = 3;
const WINDOWS_BOARD_W = 340;
const WINDOWS_TALL_W = 200;
const WINDOWS_GAP = 10;
const WINDOW_ROUND = 100;
const WINDOW_SMALL = 14;

// ---------- the four desktop cuts, as functions of a part's size ----------
/** The radius of the picture's rounded corner under Next meeting (200 at the board's 520 width, less the gutter). */
const getHornNest = (width: number): number => Math.round(NEXT_BITE * (width / NEXT_BOARD_W)) - LOOK_GUTTER;

/** Next meeting's tail: the lower right bitten by a circle of 200 at the board's 520 x 343 (it scales with the
 *  width; the corners stay 28). */
function getNextCut(width: number, height: number, options: { flatH?: number; isNested?: boolean } = {}) {
  const { flatH, isNested = false } = options;
  // (nested, the horn's: the picture under the card has its corner rounded by `nest`; the tail runs round it one
  // gutter off, on the same centre (w - nest, flat + gutter + nest), so the gutter is 20 along the whole edge. At the
  // board's width that is the hand-drawn 200 / 180 exactly; the lone card keeps the board's numbers scaled.)
  const scale = width / NEXT_BOARD_W,
    nest = isNested ? getHornNest(width) : NEXT_LONE_NEST * scale,
    biteRadius = isNested ? nest + LOOK_GUTTER : NEXT_BITE * scale,
    flat = flatH ?? Math.round((height * NEXT_FLAT) / NEXT_BOARD_H),
    endY = isNested
      ? flat + biteRadius - Math.sqrt(biteRadius * biteRadius - nest * nest)
      : flat + biteRadius - biteRadius * Math.sqrt(1 - NEXT_BITE_SQUARED);
  const ends = {
    topEnd: width - CORNER,
    right: width,
    endY,
    rx: biteRadius,
    ry: biteRadius,
    endX: width - nest,
    foot: flat
  };
  return { kind: 'tail', clip: 'next', draw: 'foot', at: { ...ends, footCorner: flat - CORNER } };
}

/** Best guess's arch: the feet run beside a circle; the arch is the circle's radius plus the gutter (board 300 x 520,
 *  a circle of 280). */
const getGuessCut = (width: number, height: number, archRadius?: number) => {
  const radius = archRadius ?? width / HALF - ARCH_SIDE_GAP;
  return { kind: 'arch', clip: 'guess', draw: 'arch', r: radius, at: { w: width, h: height, r: radius } };
};

/** Contradictions' L: the upper right bitten by the small card (board 620 x 640); its inner corner is 80, the small
 *  card's 60 plus the gutter. The notch starts at `notchX` (px from the card's left edge) when it is given, so the
 *  small card's gutter can sit on a shared gutter line (rule 68); else at the board's 260 / 620 of the width. */
const getLCut = (width: number, height: number, notch: { x?: number; y?: number } = {}) => ({
  kind: 'bite',
  clip: 'l',
  draw: 'notchTop',
  at: {
    w: width,
    h: height,
    sx: notch.x ?? Math.round((width * L_NOTCH_X) / L_BOARD_W),
    sy: notch.y ?? Math.round((height * L_NOTCH_Y) / L_BOARD_H),
    r: 80
  }
});

/** Verbal's tail: the lower right flares out over the card under it (board 920 x 295; an arc of 140 by 72). */
function getVerbalCut(width: number, height: number) {
  const scale = width / VERBAL_BOARD_W,
    flat = height - VERBAL_FOOT,
    endY = flat + VERBAL_ARC_H * (1 - Math.sqrt(1 - (VERBAL_REACH / VERBAL_ARC_W) ** SQUARED));
  const ends = {
    topEnd: width - CORNER,
    right: width,
    endY,
    rx: VERBAL_ARC_W * scale,
    ry: VERBAL_ARC_H,
    endX: width - VERBAL_REACH * scale,
    foot: flat
  };
  return { kind: 'tail', clip: 'verbal', draw: 'foot', at: { ...ends, footCorner: flat - CORNER } };
}

const makeLone = (width: number, height: number, cut: unknown) => [
  { id: 'card', rect: { x: 0, y: 0, w: width, h: height }, shape: makeBox(LOOK_CORNERS), cut }
];

// ---------- the seven desktop interlocks ----------
// Horn: the Next meeting card, bitten by a circle of 200; the picture under it nests in the bite (200 - 20).
// The upper card is `upperH` tall when that is given (Headlines: its top cards take more of the band), else the board's
// 343 / 640 of the height.
function getHorn({ w, h, upperH, flatH }: Size) {
  const scale = w / NEXT_BOARD_W,
    topH = upperH ?? Math.round((h * NEXT_BOARD_H) / HORN_BOARD_H),
    flat = flatH ?? Math.round((topH * NEXT_FLAT) / NEXT_BOARD_H),
    bottomY = flat + LOOK_GUTTER,
    nest = getHornNest(w);
  return [
    {
      id: 'top',
      rect: { x: 0, y: 0, w, h: topH },
      shape: makeBox(LOOK_CORNERS),
      cut: { ...getNextCut(w, topH, { flatH: flat, isNested: true }), isFlatSent: flatH !== undefined },
      concentric: { with: 'bottom', r: nest + LOOK_GUTTER, partnerR: nest, gutter: LOOK_GUTTER }
    },
    {
      id: 'bottom',
      rect: { x: 0, y: bottomY, w, h: h - bottomY },
      shape: makeBox([CORNER, nest, CORNER, Math.round(HORN_LOWER_CORNER * scale)])
    }
  ];
}

// Foot: the Best guess card over the circle under it, which fills the column (so it stands a gutter from the cards
// either side of the column, like every other part). The arch is cut for the circle that is drawn: its radius plus the
// gutter; a circle as wide as the card leaves the card no feet. A column wider than the circle's board size (maxCircle)
// keeps the circle at that size, at the middle. The circle is an even width (a whole-pixel radius) unless the column
// says it fills it (`isColumnFilled`, rule 68): then a column of an odd width has an odd circle (a radius of half a
// pixel), so the circle and its column end on the same pixel and the gutter beside them stays on its shared line.
function getFoot({ w, h, maxCircle, isColumnFilled, bottomCorner }: Size) {
  const room = Math.min(w, maxCircle ?? w),
    circleW = isColumnFilled ? room : HALF * Math.floor(room / HALF),
    // (an arch: its top rises so its straight sides start curving where the quote picture's corner does)
    rise = Math.max(0, circleW / HALF - getHornNest(w)),
    circleH = circleW + rise,
    topH = Math.round(h - circleW / HALF - rise), // (the card ends at the arch's spring line, as the round top)
    archRadius = circleW / HALF + LOOK_GUTTER;
  return [
    {
      id: 'top',
      rect: { x: 0, y: 0, w, h: topH },
      shape: makeBox(LOOK_CORNERS),
      cut: { ...getGuessCut(w, topH, archRadius), isRadiusSent: true },
      concentric: { with: 'circle', r: archRadius, partnerR: circleW / HALF, gutter: LOOK_GUTTER }
    },
    {
      id: 'circle',
      rect: { x: Math.round((w - circleW) / HALF), y: h - circleH, w: circleW, h: circleH },
      shape: makeCircle(circleW, bottomCorner)
    }
  ];
}

// Turn: an L around a small card; the card stands a gutter off the L's inner corner.
function getTurn({ w, h, notchX, notchY }: Size) {
  const cut = getLCut(w, h, { x: notchX, y: notchY }),
    innerX = cut.at.sx + LOOK_GUTTER;
  return [
    {
      id: 'top',
      rect: { x: 0, y: 0, w, h },
      shape: makeBox(LOOK_CORNERS),
      // (a notch moved onto a gutter line goes out with the part, so the card is clipped where the small card stands)
      cut: { ...cut, isNotchSent: notchX !== undefined },
      concentric: { with: 'inner', r: cut.at.r, partnerR: 60, gutter: LOOK_GUTTER }
    },
    {
      id: 'inner',
      rect: { x: innerX, y: 0, w: w - innerX, h: cut.at.sy - LOOK_GUTTER },
      shape: makeBox([CORNER, CORNER, CORNER, TURN_CARD_CORNER])
    }
  ];
}

// Porthole: a circle sits over the card's right end; the card is bitten round it, one gutter off.
function getPorthole({ w, h, cardW }: Size) {
  const diameter = h,
    cardWidth = cardW ?? w - PORTHOLE_CARD_GAP,
    circleX = cardWidth - PORTHOLE_OVERLAP;
  return [
    {
      id: 'card',
      rect: { x: 0, y: 0, w: cardWidth, h },
      shape: makeBox([CORNER, 0, 0, PORTHOLE_CORNER]),
      cut: {
        kind: 'bite',
        circle: { x: circleX + diameter / HALF, y: h / HALF, r: diameter / HALF },
        gutter: LOOK_GUTTER
      },
      concentric: { with: 'circle', r: diameter / HALF + LOOK_GUTTER, partnerR: diameter / HALF, gutter: LOOK_GUTTER }
    },
    { id: 'circle', rect: { x: circleX, y: 0, w: diameter, h: diameter }, shape: makeCircle(diameter) }
  ];
}

// Bubble: only Verbal; its flare overlaps the top of the card under it by 15 px.
function getBubble({ w, h }: Size) {
  return [
    {
      id: 'top',
      rect: { x: 0, y: 0, w, h: BUBBLE_TOP_H },
      shape: makeBox(LOOK_CORNERS),
      cut: getVerbalCut(w, BUBBLE_TOP_H),
      concentric: {
        with: 'bottom',
        r: (VERBAL_ARC_W * w) / VERBAL_BOARD_W,
        partnerR: VERBAL_REACH,
        gutter: LOOK_GUTTER
      }
    },
    {
      id: 'bottom',
      rect: { x: 0, y: BUBBLE_LOWER_Y, w, h: h - BUBBLE_LOWER_Y },
      shape: { kind: 'box', radius: '28px 120px 28px 28px / 28px 52px 28px 28px' }
    }
  ];
}

// Boxes: equal columns, one gutter apart, each line sharing the row's width. A line that is a little too narrow for its
// boxes at the board's width shrinks them evenly (down to BOX_MIN_W); narrower than that, more start a new line.
function getBoxes({ w, h, count }: Size) {
  const total = count ?? BOXES_DEFAULT_COUNT,
    fitW = Math.floor((w - (total - 1) * LOOK_GUTTER) / total),
    isShrunk = fitW < BOX_W && fitW >= BOX_MIN_W,
    boxW = isShrunk ? fitW : BOX_W,
    perLine = Math.max(1, Math.floor((w + LOOK_GUTTER) / (boxW + LOOK_GUTTER)));
  return Array.from({ length: total }, (_, index) => {
    const line = Math.floor(index / perLine),
      inLine = Math.min(perLine, total - line * perLine),
      place = index % perLine;
    // (every line shares its width edge to edge; the last box of a line takes the pixel left over)
    const lineW = Math.floor((w - (inLine - 1) * LOOK_GUTTER) / inLine),
      boxWidth = place === inLine - 1 ? w - place * (lineW + LOOK_GUTTER) : lineW;
    return {
      id: 'box' + index,
      rect: { x: place * (lineW + LOOK_GUTTER), y: line * (h + LOOK_GUTTER), w: boxWidth, h },
      shape: makeBox(COVER_CORNERS)
    };
  });
}

// Windows: one picture cut into a tall window and two small ones; each shows its own part of the picture.
function getWindows({ w, h }: Size) {
  const scale = w / WINDOWS_BOARD_W,
    leftW = Math.round(WINDOWS_TALL_W * scale),
    gap = Math.round(WINDOWS_GAP * scale),
    rightX = leftW + gap,
    topH = Math.round((h - gap) / HALF);
  return [
    {
      id: 'tall',
      rect: { x: 0, y: 0, w: leftW, h },
      shape: makeBox([WINDOW_ROUND, WINDOW_SMALL, WINDOW_SMALL, WINDOW_SMALL])
    },
    {
      id: 'upper',
      rect: { x: rightX, y: 0, w: w - rightX, h: topH },
      shape: makeBox([WINDOW_SMALL, WINDOW_ROUND, WINDOW_SMALL, WINDOW_SMALL])
    },
    {
      id: 'lower',
      rect: { x: rightX, y: topH + gap, w: w - rightX, h: h - topH - gap },
      shape: makeBox([WINDOW_SMALL, WINDOW_SMALL, WINDOW_SMALL, WINDOW_SMALL])
    }
  ];
}

// ---------- the phone shapes (round 7 of the phone review; one 28 px gap and corner everywhere) ----------
const PHONE_GAP = 28;
const PHONE_HORN = { corner: 120, ring: 148, upperEnd: 214, lowerTop: 242, h: 442, hEmpty: 412 };
const PHONE_ARCH_MAX = 170;

// Horn (the phone Bubble: Verbal and its partner). The lower card's upper right turns on a 120 arc centred at W - 120;
// the upper card's tail runs down round it on a 148 ring (28 apart, one centre). A lower card whose words need more
// room than the mock's grows downward, never shorter; an upper card whose words need more than its box (`upperH`) grows
// too, and everything under it moves down by the same amount (the tail and the ring keep their shape).
function getPhoneHorn({ w, isEmpty, lowerH: needH, upperH: needUpperH }: Size): Recipe {
  const { corner, ring } = PHONE_HORN,
    reach = Math.sqrt(ring * ring - corner * corner),
    baseUpperH = Math.ceil(PHONE_HORN.lowerTop + corner - reach),
    shift = Math.max(0, Math.ceil(needUpperH ?? 0) - baseUpperH),
    upperEnd = PHONE_HORN.upperEnd + shift,
    lowerTop = PHONE_HORN.lowerTop + shift,
    lowerH = Math.max((isEmpty ? PHONE_HORN.hEmpty : PHONE_HORN.h) - PHONE_HORN.lowerTop, needH ?? 0),
    centreX = w - corner,
    centreY = lowerTop + corner,
    footY = centreY - reach;
  const tailEnds = {
      topEnd: w - CORNER,
      right: toExact(w),
      endY: footY,
      rx: toExact(ring),
      ry: toExact(ring),
      endX: toExact(centreX)
    },
    tail = { kind: 'tail', draw: 'foot', at: { ...tailEnds, foot: upperEnd, footCorner: upperEnd - CORNER } };
  const parts = [
    {
      id: 'upper',
      rect: { x: 0, y: 0, w, h: Math.ceil(footY) },
      shape: makeBox(LOOK_CORNERS),
      cut: tail,
      concentric: { with: 'lower', r: ring, partnerR: corner, gutter: PHONE_GAP }
    },
    { id: 'lower', rect: { x: 0, y: lowerTop, w, h: lowerH }, shape: makeBox([CORNER, corner, CORNER, CORNER]) }
  ];
  const facts = { h: lowerTop + lowerH, corner, ring, centre: { x: centreX, y: centreY } };
  return { name: 'phoneHorn', platform: 'phone', board: { w, h: facts.h }, parts, facts };
}

// Step (the rare, button-like card): the card is notched round the flat square that is the button; the notch is the
// square's 28 corner plus the 28 gap. Mock numbers at 334 wide: card 0-360, square 210, 150 x 146, card below 388.
function getPhoneStep({ w }: Size): Recipe {
  const squareW = 150,
    squareX = w - squareW;
  const parts = [
    {
      id: 'card',
      rect: { x: 0, y: 0, w, h: 360 },
      shape: makeBox(LOOK_CORNERS),
      cut: { kind: 'bite', draw: 'notchFoot', at: { w, x: squareX, top: 182, r: 56, bottom: 360, gap: PHONE_GAP } },
      concentric: { with: 'square', r: 56, partnerR: 28, gutter: PHONE_GAP }
    },
    { id: 'square', rect: { x: squareX, y: 210, w: squareW, h: 146 }, shape: makeBox(LOOK_CORNERS) },
    { id: 'below', rect: { x: 0, y: 388, w, h: 120 }, shape: makeBox(LOOK_CORNERS) }
  ];
  return { name: 'phoneStep', platform: 'phone', board: { w, h: 508 }, parts, facts: { h: 508 } };
}

// Arch window: a round top (radius half the width, 170 at most, and room left for the 28 px foot), a flat foot at 28.
function getPhoneArch({ w, h }: Size): Recipe {
  const top = Math.min(PHONE_ARCH_MAX, Math.floor(w / HALF), h - CORNER);
  const parts = [
    { id: 'arch', rect: { x: 0, y: 0, w, h }, shape: { kind: 'box', radius: `${top}px ${top}px 28px 28px` } }
  ];
  return { name: 'phoneArch', platform: 'phone', board: { w, h }, parts };
}

// ---------- the book of recipes ----------
type Maker = { board: Size; make: (size: Size) => any[] | Recipe; platform?: 'phone' };
const BOOK: Record<string, Maker> = {
  next: {
    board: { w: 520, h: 343 },
    make: ({ w, h, flatH }) => makeLone(w, h, getNextCut(w, h, { flatH, isNested: flatH !== undefined }))
  },
  guess: {
    board: { w: 300, h: 520 },
    make: ({ w, h, archRadius }) => makeLone(w, h, getGuessCut(w, h, archRadius))
  },
  l: {
    board: { w: 620, h: 640 },
    make: ({ w, h, notchX, notchY }) => makeLone(w, h, getLCut(w, h, { x: notchX, y: notchY }))
  },
  verbal: { board: { w: 920, h: 295 }, make: ({ w, h }) => makeLone(w, h, getVerbalCut(w, h)) },
  horn: { board: { w: 520, h: 640 }, make: getHorn },
  foot: { board: { w: 300, h: 640, maxCircle: 240 }, make: getFoot },
  turn: { board: { w: 620, h: 640 }, make: getTurn },
  porthole: { board: { w: 920, h: 220 }, make: getPorthole },
  bubble: { board: { w: 920, h: 540 }, make: getBubble },
  boxes: { board: { w: 920, h: 190, count: 3 }, make: getBoxes },
  windows: { board: { w: 340, h: 400 }, make: getWindows },
  phoneHorn: { board: { w: 334, h: 442 }, make: getPhoneHorn, platform: 'phone' },
  phoneStep: { board: { w: 334, h: 508 }, make: getPhoneStep, platform: 'phone' },
  phoneArch: { board: { w: 334, h: 300 }, make: getPhoneArch, platform: 'phone' }
};

/** One shape's recipe at a size (its board size when none is given), every part with its safe areas. Throws on a
 *  name that is not one of the 14. */
function getShapeRecipe(name: string, size?: Size): Recipe {
  const maker = BOOK[name];
  if (!maker) throw new Error(`Unknown Look shape: ${name}`);
  const board = size ?? maker.board,
    made = maker.make(board),
    recipe: Recipe = Array.isArray(made) ? { name, platform: 'desktop', board, parts: made } : made;
  return { ...recipe, board, parts: recipe.parts.map(withSafe) };
}

/** A shape drawn: each part as the renderer reads it, plus its path (desktop clips at the part's own size; phone
 *  pieces as their own paths). */
function drawShape(name: string, size?: Size) {
  const recipe = getShapeRecipe(name, size),
    sep = recipe.platform === 'phone' ? ',' : ' ';
  return recipe.parts.map((part: any) => ({ ...drawPart(part), path: drawPath(part, sep) ?? undefined }));
}

if (typeof module !== 'undefined') {
  module.exports = { LOOK_SHAPES, PHONE_GAP, getShapeRecipe, drawShape };
}
