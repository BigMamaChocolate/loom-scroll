// caps: none
// Tapestry (view): Look 2 line work: cosmic hairlines, one thin motif per card, nothing dense. Pure functions that
// return SVG strings (the eight symbols, the hero drawing and the Thin notes ring); ported from
// design-pack/look2/line-work.js, same geometry. The parts they are made of are in look-parts.ts.
// RULE FOR THE CALLER: one motif per card. Draw it with drawLookSymbol, or lay the parts out yourself.
// Every function takes at most three arguments, with a point as [x, y]; the design pack called them with cx, cy first.
// Tested in Node: tapestry/test/art/look-symbols.test.js.
const {
  FULL_TURN,
  drawArches,
  drawDot,
  drawDotted,
  drawEightPoint,
  drawFloor,
  drawLine,
  drawRays,
  drawRing,
  drawScallop,
  drawSpark,
  getArchGeometry,
  getPolar,
  round
} = require('./look-parts.ts');

type Point = [number, number];

/** The size of the card a motif is drawn for, in px. */
interface LookBox {
  width: number;
  height: number;
}

/** Where an arch stands: its middle, the height of its springing line, the height of its foot. */
interface ArchFoot {
  centreX: number;
  spring: number;
  base: number;
}

const QUARTER_TURN = 90;
const TWICE = 2;

// ---------- symbols ----------
const HALO = { ringDotted: 1.26, spark: 0.68 };

function drawHalo(centre: Point, radius: number, hasAxis = false): string {
  const [centreX, centreY] = centre;
  const reach = radius * TWICE;
  const stem = hasAxis
    ? drawLine([centreX, centreY - reach], [centreX, centreY - radius]) +
      drawLine([centreX, centreY + radius], [centreX, centreY + reach]) +
      drawDot([centreX, centreY - reach]) +
      drawDot([centreX, centreY + reach])
    : '';
  return (
    drawRing(centre, radius) +
    drawDotted(centre, radius * HALO.ringDotted) +
    drawSpark(centre, radius * HALO.spark) +
    stem
  );
}

const ROSETTE = {
  inner: 0.94,
  innerOpacity: 0.5,
  petal: 0.47,
  petalOpacity: 0.75,
  hub: 0.08,
  hubOpacity: 0.8,
  dot: 2.2
};
const ROSETTE_PETALS = 8;

function drawRosette(centre: Point, radius: number, petals = ROSETTE_PETALS): string {
  let out = drawRing(centre, radius) + drawRing(centre, radius * ROSETTE.inner, ROSETTE.innerOpacity);
  for (let index = 0; index < petals; index++) {
    const petalCentre = getPolar(centre, radius * ROSETTE.petal, (index * FULL_TURN) / petals);
    out += drawRing(petalCentre, radius * ROSETTE.petal, ROSETTE.petalOpacity);
  }
  return out + drawRing(centre, radius * ROSETTE.hub, ROSETTE.hubOpacity) + drawDot(centre, ROSETTE.dot);
}

const COMPASS = {
  ringMiddle: 0.76,
  ringInner: 0.52,
  ringOpacity: 0.7,
  tip: 0.13,
  star: 0.38,
  eighth: 45
};

function drawCompass(centre: Point, radius: number): string {
  const middle = radius * COMPASS.ringMiddle;
  const inner = radius * COMPASS.ringInner;
  let out = drawRing(centre, radius) + drawRing(centre, middle, COMPASS.ringOpacity);
  out += drawRing(centre, inner, COMPASS.ringOpacity);
  for (let degrees = 0; degrees < FULL_TURN; degrees += COMPASS.eighth) {
    const spoke = drawLine(getPolar(centre, inner, degrees), getPolar(centre, radius, degrees), COMPASS.ringOpacity);
    out += spoke + drawDot(getPolar(centre, middle, degrees));
  }
  for (let degrees = 0; degrees < FULL_TURN; degrees += QUARTER_TURN) {
    out += drawSpark(getPolar(centre, radius, degrees), radius * COMPASS.tip);
  }
  return out + drawEightPoint(centre, radius * COMPASS.star) + drawDot(centre);
}

const CRESCENT = {
  outer: 0.72,
  inner: 0.8,
  cut: 52,
  star: 0.46,
  starSpark: 0.16,
  starRing: 0.24,
  starRingOpacity: 0.7,
  ringOpacity: 0.8,
  orbit: 1.3,
  orbitAngle: -40,
  orbitDot: 3.6
};

function drawCrescent(centre: Point, radius: number): string {
  const outer = round(radius * CRESCENT.outer);
  const inner = round(outer * CRESCENT.inner);
  const start = getPolar(centre, outer, -CRESCENT.cut);
  const end = getPolar(centre, outer, CRESCENT.cut);
  const outerEdge = `M${start.join(' ')}A${outer} ${outer} 0 1 0 ${end.join(' ')}`;
  const outline = `${outerEdge}A${inner} ${inner} 0 1 1 ${start.join(' ')}Z`;
  const moon = `<path d="${outline}" fill="currentColor" stroke="none"></path>`;
  const starCentre: Point = [centre[0] + outer * CRESCENT.star, centre[1]];
  const orbitDot = getPolar(centre, radius * CRESCENT.orbit, CRESCENT.orbitAngle);
  return (
    moon +
    drawSpark(starCentre, radius * CRESCENT.starSpark) +
    drawRing(starCentre, radius * CRESCENT.starRing, CRESCENT.starRingOpacity) +
    drawRing(centre, radius, CRESCENT.ringOpacity) +
    drawDotted(centre, radius * CRESCENT.orbit) +
    drawDot(orbitDot, CRESCENT.orbitDot)
  );
}

const SUNBURST = { ring: 0.5, ringOuter: 0.57, ringOuterOpacity: 0.6, rayInner: 0.66, rayStep: 7.5 };

const drawSunburst = (centre: Point, radius: number): string =>
  drawRing(centre, radius * SUNBURST.ring) +
  drawRing(centre, radius * SUNBURST.ringOuter, SUNBURST.ringOuterOpacity) +
  drawRays(centre, { inner: radius * SUNBURST.rayInner, outer: radius }, { step: SUNBURST.rayStep });

const TWIN = {
  tall: 2.2,
  wide: 1.5,
  wideOpacity: 0.7,
  hub: 0.14,
  hubOpacity: 0.9,
  hubDot: 3,
  corner: 1.2,
  cornerRing: 3.5
};
const TWIN_CORNER_OPACITY = 0.8;

function drawTwin(centre: Point, radius: number): string {
  const [centreX, centreY] = centre;
  const corner = radius * TWIN.corner;
  return (
    drawRing([centreX, centreY - radius], radius) +
    drawRing([centreX, centreY + radius], radius) +
    drawLine([centreX, centreY - radius * TWIN.tall], [centreX, centreY + radius * TWIN.tall]) +
    drawLine([centreX - radius * TWIN.wide, centreY], [centreX + radius * TWIN.wide, centreY], TWIN.wideOpacity) +
    drawRing(centre, radius * TWIN.hub, TWIN.hubOpacity) +
    drawDot(centre, TWIN.hubDot) +
    drawDot([centreX, centreY - radius]) +
    drawDot([centreX, centreY + radius]) +
    drawRing([centreX - corner, centreY - corner], TWIN.cornerRing, TWIN_CORNER_OPACITY) +
    drawRing([centreX + corner, centreY + corner], TWIN.cornerRing, TWIN_CORNER_OPACITY)
  );
}

const VENN = { lobeAt: 0.42, lobe: 0.62, lobeOpacity: 0.85, hub: 0.16, hubDot: 3 };

function drawVenn(centre: Point, radius: number): string {
  let lobes = '';
  for (let degrees = 0; degrees < FULL_TURN; degrees += QUARTER_TURN) {
    const lobeCentre = getPolar(centre, radius * VENN.lobeAt, degrees);
    lobes += drawRing(lobeCentre, radius * VENN.lobe, VENN.lobeOpacity);
  }
  return lobes + drawRing(centre, radius * VENN.hub, VENN.lobeOpacity) + drawDot(centre, VENN.hubDot);
}

// ---------- the gate ----------
const GATE = {
  side: 0.42,
  shoulder: 0.34,
  lift: 0.1,
  shoulderCurve: 0.04,
  crown: 0.5,
  neckOpacity: 0.8,
  sparkRise: 0.2,
  sparkSize: 0.16,
  upperRing: 0.46,
  upperRingSize: 0.36,
  lowerRing: 0.56,
  lowerRingSize: 0.28,
  ringOpacity: 0.75,
  upperDot: 0.1,
  lowerDot: 1.02,
  dotSize: 3,
  floorGap: 6,
  floorReach: 1.24
};

/** The line that runs up both sides of the gate and over its crown. */
function makeGateNeck(foot: ArchFoot, radius: number): string {
  const { centreX, spring, base } = foot;
  const side = radius * GATE.side;
  const shoulder = round(spring + radius * GATE.shoulder);
  const lift = round(spring - radius * GATE.lift);
  const inLeft = round(centreX - radius * GATE.shoulderCurve);
  const inRight = round(centreX + radius * GATE.shoulderCurve);
  const leftCurve = `C${round(centreX - side)} ${round(spring)} ${inLeft} ${lift}`;
  const crown = ` ${centreX} ${round(spring - radius * GATE.crown)}`;
  const rightCurve = `C${inRight} ${lift} ${round(centreX + side)} ${round(spring)}`;
  return (
    `M${round(centreX - side)} ${base}V${shoulder}${leftCurve}${crown}${rightCurve} ` +
    `${round(centreX + side)} ${shoulder}V${base}`
  );
}

/** The gate: `spring` is the height of the arch's springing line, `base` where the gate stands. */
function drawGate(foot: ArchFoot, radius: number): string {
  const { centreX, spring, base } = foot;
  const top = spring - getArchGeometry(radius).rise;
  const upper: Point = [centreX, spring - radius * GATE.upperRing];
  const lower: Point = [centreX, spring + radius * GATE.lowerRing];
  return (
    drawSpark([centreX, top - radius * GATE.sparkRise], radius * GATE.sparkSize) +
    drawLine([centreX, top], [centreX, base]) +
    drawArches(foot, radius) +
    `<path d="${makeGateNeck(foot, radius)}" fill="none" stroke-opacity="${GATE.neckOpacity}"></path>` +
    drawRing(upper, radius * GATE.upperRingSize, GATE.ringOpacity) +
    drawRing(lower, radius * GATE.lowerRingSize, GATE.ringOpacity) +
    drawDot([centreX, spring - radius * GATE.upperDot], GATE.dotSize) +
    drawDot([centreX, spring + radius * GATE.lowerDot]) +
    drawFloor([centreX, base + GATE.floorGap], radius * GATE.floorReach)
  );
}

// ---------- the hero drawing and the Thin notes ring ----------
const HERO = {
  centreX: 462,
  rayCentreY: 406,
  rayInner: 228,
  rayOuter: 300,
  rayStep: 6,
  rayFrom: -144,
  rayTo: -36,
  sparkY: 62,
  sparkSize: 30,
  stemTop: 98,
  stemBottom: 496,
  stemOpacity: 0.7,
  archSpring: 372,
  archRadius: 124,
  archCount: 2,
  ringY: 330,
  ringSize: 42,
  ringOpacity: 0.8,
  topDotY: 252,
  hubDot: 3,
  lowDotY: 430,
  floorY: 502,
  floorHalf: 150,
  sideSpark: { x: 300, y: 336, size: 13 },
  farSpark: { x: 626, y: 298, size: 10 },
  strayDot: { x: 332, y: 262 }
};

/** Drawn to the keyhole in the hero picture: the sky is the sun, its rays fill the black ring, the arch in the sky. */
function drawHeroLookLines(): string {
  const centreX = HERO.centreX;
  const sweep = { step: HERO.rayStep, from: HERO.rayFrom, to: HERO.rayTo };
  const rayReach = { inner: HERO.rayInner, outer: HERO.rayOuter };
  const arch: ArchFoot = { centreX, spring: HERO.archSpring, base: HERO.stemBottom };
  const { sideSpark, farSpark, strayDot } = HERO;
  return (
    drawRays([centreX, HERO.rayCentreY], rayReach, sweep) +
    drawSpark([centreX, HERO.sparkY], HERO.sparkSize) +
    drawLine([centreX, HERO.stemTop], [centreX, HERO.stemBottom], HERO.stemOpacity) +
    drawArches(arch, HERO.archRadius, HERO.archCount) +
    drawRing([centreX, HERO.ringY], HERO.ringSize, HERO.ringOpacity) +
    drawDot([centreX, HERO.topDotY]) +
    drawDot([centreX, HERO.ringY], HERO.hubDot) +
    drawDot([centreX, HERO.lowDotY]) +
    drawFloor([centreX, HERO.floorY], HERO.floorHalf) +
    drawSpark([sideSpark.x, sideSpark.y], sideSpark.size) +
    drawSpark([farSpark.x, farSpark.y], farSpark.size) +
    drawDot([strayDot.x, strayDot.y])
  );
}

const THIN = {
  ringCentre: 270,
  ringRadius: 134,
  lobes: { count: 16, gap: 40 },
  ringY: 56,
  ringSize: 10,
  ringOpacity: 0.85,
  dotSize: 2.2,
  hairlineOpacity: 0.6,
  hairlines: { leftFrom: 120, leftTo: 212, rightFrom: 328, rightTo: 420 }
};

/** The Thin notes card: a scalloped ring open at the sides, a small ring on top between two hairlines. A card too small
 *  for its words to sit inside the ring leaves the ring out (`hasRing` false). */
function drawThinLookLines(hasRing = true): string {
  const { ringCentre, ringY, hairlines } = THIN;
  const topCentre: Point = [ringCentre, ringY];
  return (
    (hasRing ? drawScallop([ringCentre, ringCentre], THIN.ringRadius, THIN.lobes) : '') +
    drawRing(topCentre, THIN.ringSize, THIN.ringOpacity) +
    drawDot(topCentre, THIN.dotSize) +
    drawLine([hairlines.leftFrom, ringY], [hairlines.leftTo, ringY], THIN.hairlineOpacity) +
    drawLine([hairlines.rightFrom, ringY], [hairlines.rightTo, ringY], THIN.hairlineOpacity)
  );
}

// ---------- one motif on a card ----------
const LOOK_SYMBOL_NAMES = ['gate', 'halo', 'rosette', 'compass', 'crescent', 'sunburst', 'twin', 'venn'] as const;
type LookSymbolName = (typeof LOOK_SYMBOL_NAMES)[number];

// Each symbol is centred in the box, sized as on the Symbols board (a 168 x 400 card). The gate is drawn so that its
// whole drawing (crown spark to the floor lines) is centred, 196 px tall, inside the 240 px tile with 20 px to spare.
const GATE_ON_CARD = { radius: 48, springAbove: 28, baseBelow: 78 };
// (the twin is 33, not the Symbols board's 38: at 38 it is 167 px tall, and the shortest tile it sits in is 190 px,
// which left 11 px to the tile's edge; at 33 it is 145 px tall, 22 px clear of it. One size for the kind, every card)
const CARD_RADIUS = { halo: 50, rosette: 62, compass: 60, crescent: 48, sunburst: 66, twin: 33, venn: 62 };
type DrawAt = (centreX: number, centreY: number) => string;
const SYMBOL_DRAWINGS: Record<LookSymbolName, DrawAt> = {
  gate: (centreX, centreY) =>
    drawGate(
      { centreX, spring: centreY - GATE_ON_CARD.springAbove, base: centreY + GATE_ON_CARD.baseBelow },
      GATE_ON_CARD.radius
    ),
  halo: (centreX, centreY) => drawHalo([centreX, centreY], CARD_RADIUS.halo),
  rosette: (centreX, centreY) => drawRosette([centreX, centreY], CARD_RADIUS.rosette),
  compass: (centreX, centreY) => drawCompass([centreX, centreY], CARD_RADIUS.compass),
  crescent: (centreX, centreY) => drawCrescent([centreX, centreY], CARD_RADIUS.crescent),
  sunburst: (centreX, centreY) => drawSunburst([centreX, centreY], CARD_RADIUS.sunburst),
  twin: (centreX, centreY) => drawTwin([centreX, centreY], CARD_RADIUS.twin),
  venn: (centreX, centreY) => drawVenn([centreX, centreY], CARD_RADIUS.venn)
};

// A project cover (Projects board): the motif is larger and sits 160 px down the cover, not at its middle.
const COVER_SYMBOL_TOP = 160;
const COVER_RADIUS = { halo: 62, rosette: 108, compass: 100, crescent: 80, sunburst: 112 };
const COVER_SYMBOL_DRAWINGS: Partial<Record<LookSymbolName, DrawAt>> = {
  halo: (centreX, centreY) => drawHalo([centreX, centreY], COVER_RADIUS.halo, true),
  rosette: (centreX, centreY) => drawRosette([centreX, centreY], COVER_RADIUS.rosette),
  compass: (centreX, centreY) => drawCompass([centreX, centreY], COVER_RADIUS.compass),
  crescent: (centreX, centreY) => drawCrescent([centreX, centreY], COVER_RADIUS.crescent),
  sunburst: (centreX, centreY) => drawSunburst([centreX, centreY], COVER_RADIUS.sunburst)
};

// Two cards the board draws their motif off-centre, clear of the words: the Verbal card's halo at the right end, the
// Contradictions card's twin in the upper left column of its L (its left edge on the 32 px inner margin, its top 56 px
// down: stamp 12 + 24 + the 20 px law).
// (the Verbal halo's dotted ring, 63 px out, ends on the 36 px inner margin: the card's words start 36 px in, so the
// art's right edge is the text block's inner right edge, which the box check wants)
const VERBAL_HALO = { fromRight: 99, centreY: 112, radius: 50 };
// (the twin: the review mock's size, 168 x 246 (user, 2026-11-24: "same size as the mocks"); the clear pass centres it)
const CONTRA_TWIN_LEFT = 32;
const CONTRA_TWIN_TOP = 56;
const CONTRA_TWIN_RADIUS = 56;
const CONTRA_TWIN = {
  centreX: CONTRA_TWIN_LEFT + CONTRA_TWIN_RADIUS * TWIN.wide,
  centreY: CONTRA_TWIN_TOP + CONTRA_TWIN_RADIUS * TWIN.tall,
  radius: CONTRA_TWIN_RADIUS
};
type PlacedDraw = (width: number, height: number) => string;
const PLACED_SYMBOLS: Record<string, Partial<Record<LookSymbolName, PlacedDraw>>> = {
  verbal: {
    halo: (width) => drawHalo([width - VERBAL_HALO.fromRight, VERBAL_HALO.centreY], VERBAL_HALO.radius)
  },
  contra: { twin: () => drawTwin([CONTRA_TWIN.centreX, CONTRA_TWIN.centreY], CONTRA_TWIN.radius) }
};

/** A whole svg with one motif in `colour` (used for both stroke and fill), centred in the box. One motif per card.
 *  `style` is the colour, then the role: 'cover' draws the project cover's size and place, 'verbal' and 'contra' the
 *  placed motifs of those cards, where the board has one; any other role is the card motif. */
function drawLookSymbol(name: LookSymbolName, box: LookBox, ...style: string[]): string {
  const [colour, role = 'card'] = style;
  const draw = SYMBOL_DRAWINGS[name];
  if (!draw) throw new Error(`Unknown Look 2 symbol: ${name}`);
  const { width, height } = box;
  const coverDraw = role === 'cover' ? COVER_SYMBOL_DRAWINGS[name] : undefined;
  const placed = PLACED_SYMBOLS[role]?.[name];
  let body = draw(round(width / TWICE), round(height / TWICE));
  if (coverDraw) body = coverDraw(round(width / TWICE), COVER_SYMBOL_TOP);
  else if (placed) body = placed(width, height);
  const css = `position: absolute; left: 0; top: 0; color: ${colour}; stroke: ${colour}; stroke-width: 1.1`;
  const opening = `<svg class="lines" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"`;
  return `${opening} aria-hidden="true" style="${css}" stroke="${colour}" stroke-width="1.1"><g>${body}</g></svg>`;
}

if (typeof module !== 'undefined') {
  module.exports = {
    LOOK_SYMBOL_NAMES,
    drawCompass,
    drawCrescent,
    drawGate,
    drawHalo,
    drawHeroLookLines,
    drawLookSymbol,
    drawRosette,
    drawSunburst,
    drawThinLookLines,
    drawTwin,
    drawVenn
  };
}
