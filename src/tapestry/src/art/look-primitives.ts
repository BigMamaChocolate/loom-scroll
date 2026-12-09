// caps: none
/* eslint-disable no-magic-numbers, id-length --
   the five primitives' fixed-pixel geometry (28 px corners, the arch's feet) is the Feed board's. */
// Tapestry (art): the five shape primitives every Look shape is made of, and the one renderer that draws them.
// A part is a base (a rounded box with a corner set, or a circle of a board diameter) with at most one cut: a bite (a
// neighbour cut out of it, its radius plus one gutter), an arch (today's Best guess foot) or a tail (today's Verbal
// and Next meeting sweep). Radii are fixed pixels, so a part grows like furniture, never like a picture.
// Recipes (look-shape-recipes.ts) say what to draw; this file only draws it. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/art/look-shape-recipes.test.js.

type Rect = { x: number; y: number; w: number; h: number };
/** A number to print: a number is printed to one decimal, a string (made with `raw`) exactly as it is. */
type Num = number | string;
type Circle = { x: number; y: number; r: number };
type Box = { kind: 'box'; corners?: number[]; radius?: string };
/** A circle; with `bottom`, an arch: the top half stays round, the two lower corners take that radius and the sides
 *  run straight down to them. */
type CircleBase = { kind: 'circle'; d: number; bottom?: number };
/** How a cut is written as a path: round the lower right (foot), round the upper right (top), the arch's feet, or a
 *  card-shaped notch at the upper right (notchTop) or the lower right (notchFoot).
 *  No `draw`: a bite drawn as a mask. */
type Draw = 'foot' | 'top' | 'arch' | 'notchTop' | 'notchFoot';
type Cut = {
  kind: 'bite' | 'arch' | 'tail';
  /** the clip name a desktop part is drawn with (getClipPath) */
  clip?: 'next' | 'guess' | 'l' | 'verbal';
  draw?: Draw;
  at?: Record<string, Num>;
  /** a bite drawn as a mask: the neighbour circle (its own radius) and the gutter round it */
  circle?: Circle;
  gutter?: number;
  /** the arch's radius (a circle's radius plus the gutter) */
  r?: number;
  /** the arch's radius goes out with the part (the Foot interlock's archRadius) */
  isRadiusSent?: boolean;
  /** the notch's start goes out with the part (the Turn interlock's notchX, when it is set on a gutter line) */
  isNotchSent?: boolean;
  /** the tail's flat foot goes out with the part (the Horn's flatH, when the card is taller than the board's), so
   *  the clip is drawn with the foot the neighbour was placed for */
  isFlatSent?: boolean;
};
type Concentric = { with: string; r: number; partnerR: number; gutter: number };
type Part = {
  id: string;
  rect: Rect;
  shape: Box | CircleBase;
  cut?: Cut;
  concentric?: Concentric;
  safe?: { desktop: Rect; phone: Rect };
};

const PRIMITIVES = ['box', 'circle', 'bite', 'arch', 'tail'] as const;

// one decimal, no trailing zero, so a board number stays a board number
const formatNumber = (value: number): string => String(+value.toFixed(1));
/** A number printed exactly as it is (the shapes that never rounded keep their digits). */
const toExact = (value: number): string => String(value);
const toText = (value: Num): string => (typeof value === 'string' ? value : formatNumber(value));
const toNumber = (value: Num): number => Number(value);

/** The four corner radii as a border-radius value. */
function getRadii(corners: number[]): string {
  return corners.map((corner) => `${corner}px`).join(' ');
}

/** A circle cut out of a card: the mask is transparent inside the circle, so what is behind shows through. */
function getBiteMask(bite: Circle): string {
  const gradient = `radial-gradient(circle ${bite.r}px at ${bite.x}px ${bite.y}px, transparent 99.4%, #000 100%)`;
  return ` -webkit-mask-image: ${gradient}; mask-image: ${gradient};`;
}

// ---------- the path writers (one per way a cut meets the box's outline) ----------
const getPair = (sep: string, across: Num, down: Num): string => toText(across) + sep + toText(down);
/** An arc to `end`: [sweep flag, across, down]. */
const getArc = (sep: string, radii: [Num, Num], end: [number, Num, Num]): string =>
  `A${getPair(sep, radii[0], radii[1])} 0 0 ${end[0]} ${getPair(sep, end[1], end[2])}`;
const closeLeft = (sep: string, footCorner: Num): string =>
  `H28${getArc(sep, [28, 28], [1, 0, footCorner])}V28${getArc(sep, [28, 28], [1, 28, 0])}Z`;

/** The lower right swept by an arc (a tail, or a circle bitten from the corner): the right side runs down to endY,
 *  the arc ends on the foot at endX. */
function writeFoot(sep: string, at: Record<string, Num>): string {
  return [
    `M${getPair(sep, 28, 0)}H${toText(at.topEnd)}${getArc(sep, [28, 28], [1, at.right, 28])}V${toText(at.endY)}`,
    `${getArc(sep, [at.rx, at.ry], [0, at.endX, at.foot])}${closeLeft(sep, at.footCorner)}`
  ].join('');
}

/** The upper right turned by an arc: convex (sweep 1, a big corner) or concave (sweep 0, a circle bitten out). */
function writeTop(sep: string, at: Record<string, Num>): string {
  return [
    `M${getPair(sep, 28, 0)}H${toText(at.topEnd)}${getArc(sep, [at.r, at.r], [toNumber(at.sweep), at.right, at.y1])}`,
    `V${toText(at.sideEnd)}${getArc(sep, [28, 28], [1, at.cornerX, at.h])}${closeLeft(sep, at.sideEnd)}`
  ].join('');
}

/** The arch: two feet run down beside a circle and end in points at its middle; the arch between them is the
 *  circle's radius plus the gutter. */
function writeArch(at: Record<string, Num>): string {
  const width = toNumber(at.w),
    height = toNumber(at.h),
    radius = toNumber(at.r),
    reach = width / 2 - radius, // (the feet's flat run to the arch: 10 at the board width, wider for a smaller arch)
    n = formatNumber;
  // (an arch as wide as its card or wider, the circle filling the column: no feet, the sides meet the arch itself)
  if (reach <= 0) {
    const edge = height - Math.sqrt(radius * radius - (width / 2) ** 2);
    return [
      `M28 0H${n(width - 28)}A28 28 0 0 1 ${n(width)} 28V${n(edge)}`,
      `A${n(radius)} ${n(radius)} 0 0 0 0 ${n(edge)}V28A28 28 0 0 1 28 0Z`
    ].join('');
  }
  return [
    `M28 0H${n(width - 28)}A28 28 0 0 1 ${n(width)} 28V${n(height - 80)}`,
    `Q${n(width)} ${n(height - 20)} ${n(width - 10)} ${n(height)}`,
    reach > 10 ? `H${n(width / 2 + radius)}` : '',
    `A${n(radius)} ${n(radius)} 0 0 0 ${n(width / 2 - radius)} ${n(height)}`,
    `${reach > 10 ? 'H10' : ''}Q0 ${n(height - 20)} 0 ${n(height - 80)}V28A28 28 0 0 1 28 0Z`
  ].join('');
}

/** A card-shaped bite at the upper right (the Turn's L): the inner corner is the neighbour's corner plus the gutter.
 *  Printed exactly (the L never rounded). */
function writeNotchTop(at: Record<string, Num>): string {
  const [w, h, sx, sy, r] = [at.w, at.h, at.sx, at.sy, at.r].map(toNumber);
  return [
    `M28 0H${sx - 28}A28 28 0 0 1 ${sx} 28V${sy - r}A${r} ${r} 0 0 0 ${sx + r} ${sy}`,
    `H${w - 28}A28 28 0 0 1 ${w} ${sy + 28}V${h - 28}A28 28 0 0 1 ${w - 28} ${h}`,
    `H28A28 28 0 0 1 0 ${h - 28}V28A28 28 0 0 1 28 0Z`
  ].join('');
}

/** A card-shaped bite at the lower right (the phone Step): the notch's corner is the square's corner plus the gap. */
function writeNotchFoot(at: Record<string, Num>): string {
  const [w, squareX, top, r, bottom, gap] = [at.w, at.x, at.top, at.r, at.bottom, at.gap].map(toNumber),
    notchX = squareX - gap,
    n = formatNumber;
  return [
    `M28,0H${n(w - 28)}A28,28 0 0 1 ${w},28V${top - 28}A28,28 0 0 1 ${n(w - 28)},${top}H${n(squareX + 28)}`,
    `A${r},${r} 0 0 0 ${n(notchX)},${top + r}V${bottom - 28}A28,28 0 0 1 ${n(notchX - 28)},${bottom}`,
    `H28A28,28 0 0 1 0,${bottom - 28}V28A28,28 0 0 1 28,0Z`
  ].join('');
}

const WRITERS: Record<Draw, (at: Record<string, Num>, sep: string) => string> = {
  foot: (at, sep) => writeFoot(sep, at),
  top: (at, sep) => writeTop(sep, at),
  arch: (at) => writeArch(at),
  notchTop: (at) => writeNotchTop(at),
  notchFoot: (at) => writeNotchFoot(at)
};

/** A box drawn as a path (the phone's pieces): 28 px corners with a bigger upper right, printed exactly. */
function writeBoxPath(rect: Rect, corners: number[]): string {
  const tr = corners[1];
  return writeTop(',', {
    topEnd: toExact(rect.w - tr),
    r: toExact(tr),
    sweep: 1,
    right: toExact(rect.w),
    y1: toExact(tr),
    sideEnd: toExact(rect.h - 28),
    cornerX: toExact(rect.w - 28),
    h: toExact(rect.h)
  });
}

/** The path a part is clipped with, in its own pixels (top left 0, 0); null for a part drawn with a radius alone. */
function drawPath(part: Part, sep = ' '): string | null {
  const cut = part.cut;
  if (cut?.draw) return WRITERS[cut.draw](cut.at ?? {}, sep);
  if (sep === ',' && part.shape.kind === 'box' && part.shape.corners)
    return writeBoxPath(part.rect, part.shape.corners);
  return null;
}

/** What a clipped part hands the renderer besides its clip name: the arch radius, the notch start. */
function getSentFacts(cut: NonNullable<Part['cut']>): Record<string, unknown> {
  const facts: Record<string, unknown> = {};
  if (cut.isRadiusSent) facts.archRadius = cut.r;
  if (cut.isNotchSent) {
    facts.notchX = cut.at?.sx;
    facts.notchY = cut.at?.sy;
  }
  if (cut.isFlatSent) facts.flatH = cut.at?.foot;
  return facts;
}

/** A part as the desktop renderer reads it: its rect, then its radii (a box's corner set or a circle's half
 *  diameter), or its clip name, and a bite mask when a neighbour circle is cut out of it. */
function drawPart(part: Part) {
  const out: Record<string, unknown> = { id: part.id, rect: part.rect },
    { shape, cut } = part;
  if (cut?.clip) {
    return { ...out, clip: cut.clip, ...getSentFacts(cut) };
  }
  if (shape.kind === 'circle') {
    const round = shape.d / 2;
    out.r = [round, round, shape.bottom ?? round, shape.bottom ?? round];
  } else if (shape.radius) out.radius = shape.radius;
  else out.r = shape.corners;
  if (cut?.kind === 'bite' && cut.circle && !cut.draw)
    out.bite = { x: cut.circle.x, y: cut.circle.y, r: cut.circle.r + (cut.gutter ?? 0) };
  return out;
}

// ---------- the safe area: where words can go, per platform ----------
// (the shape check; the card still measures its words in the DOM, since fonts and words vary)
const SAFE_PADDING = {
  desktop: [30, 34, 28, 34], // (the Look's default text padding, look-tokens.ts LOOK_PADDING_DEFAULT)
  phone: [32, 32, 30, 32] // (the phone card's padding, 32 32 30)
};

const getArea = (rect: { w: number; h: number }): number => Math.max(0, rect.w) * Math.max(0, rect.h);
const getLarger = (a: Rect, b: Rect): Rect => (getArea(b) > getArea(a) ? b : a);

/** The solid part of a part, in its own pixels: what is left once the cut (and a circle's curve) is taken off. */
function getSolid(part: Part): Rect {
  const { w, h } = part.rect,
    cut = part.cut,
    at = cut?.at ?? {};
  if (part.shape.kind === 'circle') {
    const side = part.shape.d / Math.SQRT2;
    return { x: (w - side) / 2, y: (h - side) / 2, w: side, h: side };
  }
  if (!cut) return { x: 0, y: 0, w, h };
  if (cut.draw === 'foot') return { x: 0, y: 0, w, h: toNumber(at.foot) };
  if (cut.draw === 'top')
    return getLarger(
      { x: 0, y: 0, w: toNumber(at.topEnd), h },
      { x: 0, y: toNumber(at.y1), w, h: h - toNumber(at.y1) }
    );
  if (cut.draw === 'arch') return { x: 0, y: 0, w, h: h - toNumber(at.r) };
  if (cut.draw === 'notchTop')
    return getLarger({ x: 0, y: 0, w: toNumber(at.sx), h }, { x: 0, y: toNumber(at.sy), w, h: h - toNumber(at.sy) });
  if (cut.draw === 'notchFoot') {
    const notchX = toNumber(at.x) - toNumber(at.gap);
    return getLarger({ x: 0, y: 0, w, h: toNumber(at.top) }, { x: 0, y: 0, w: notchX, h });
  }
  if (cut.circle) {
    const left = cut.circle.x - cut.circle.r - (cut.gutter ?? 0) - part.rect.x;
    return { x: 0, y: 0, w: Math.min(w, left), h };
  }
  return { x: 0, y: 0, w, h };
}

/** The safe area of a part on one platform, in the shape's pixels: the solid part less the platform's padding. */
function getSafeArea(part: Part, platform: 'desktop' | 'phone'): Rect {
  const solid = getSolid(part),
    [top, right, bottom, left] = SAFE_PADDING[platform],
    w = Math.max(0, solid.w - left - right),
    h = Math.max(0, solid.h - top - bottom),
    across = Math.min(part.rect.x + solid.x + left, part.rect.x + part.rect.w - w),
    down = Math.min(part.rect.y + solid.y + top, part.rect.y + part.rect.h - h);
  return { x: Math.max(part.rect.x, across), y: Math.max(part.rect.y, down), w, h };
}

/** A part with its safe area on both platforms. */
const withSafe = (part: Part): Part => ({
  ...part,
  safe: { desktop: getSafeArea(part, 'desktop'), phone: getSafeArea(part, 'phone') }
});

if (typeof module !== 'undefined') {
  module.exports = {
    PRIMITIVES,
    formatNumber,
    toExact,
    getRadii,
    getBiteMask,
    drawPath,
    drawPart,
    getSafeArea,
    withSafe
  };
}
