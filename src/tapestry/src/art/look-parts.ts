// caps: none
// Tapestry (view): the parts of the Look line work: cosmic hairlines made of rings, dots, lines, sparks, rays, pointed
// arches, a scalloped ring and an eight-point star. Pure functions that return SVG strings; the geometry is the design
// pack's (design-pack/look2/line-work.js) and the output is the same to the decimal (look-symbols.test.js proves it).
// The hint of Arabic is three small touches and no more: gently pointed arches (the gate and the hero), the scalloped
// ring (Thin notes) and the eight-point star inside the compass. No lattice, no script.
// Tested in Node: tapestry/test/art/look-symbols.test.js.

type Point = [number, number];

/** Where an arch stands: its middle, the height of its springing line, the height of its foot. */
interface ArchFoot {
  centreX: number;
  spring: number;
  base: number;
}

const FULL_TURN = 360;
const HALF_TURN = 180;
const HALF = 2;
const DEFAULT_RING_OPACITY = 0.9;
const DEFAULT_LINE_OPACITY = 0.8;
const DEFAULT_DOT_RADIUS = 2.4;

const round = (value: number): number => +value.toFixed(1);

/** The point `radius` away from `centre` at `degrees` (0 is to the right, 90 down). */
const getPolar = (centre: Point, radius: number, degrees: number): Point => {
  const angle = (degrees * Math.PI) / HALF_TURN;
  return [round(centre[0] + radius * Math.cos(angle)), round(centre[1] + radius * Math.sin(angle))];
};

const makeCurve = (path: string, opacity = 1): string =>
  `<path d="${path}" fill="none" stroke-opacity="${opacity}"></path>`;

const drawRing = (centre: Point, radius: number, opacity = DEFAULT_RING_OPACITY): string =>
  `<circle cx="${round(centre[0])}" cy="${round(centre[1])}" r="${round(radius)}" fill="none" ` +
  `stroke-opacity="${opacity}"></circle>`;

const drawDotted = (centre: Point, radius: number): string =>
  `<circle cx="${round(centre[0])}" cy="${round(centre[1])}" r="${round(radius)}" fill="none" stroke-opacity=".7" ` +
  `stroke-width="1.4" stroke-linecap="round" stroke-dasharray="0.1 8"></circle>`;

const drawDot = (centre: Point, radius = DEFAULT_DOT_RADIUS): string =>
  `<circle cx="${round(centre[0])}" cy="${round(centre[1])}" r="${radius}" fill="currentColor" stroke="none"></circle>`;

const drawLine = (from: Point, end: Point, opacity = DEFAULT_LINE_OPACITY): string =>
  makeCurve(`M${round(from[0])} ${round(from[1])}L${round(end[0])} ${round(end[1])}`, opacity);

// ---------- the four-pointed spark ----------
const SPARK_NEAR = 0.06;
const SPARK_FAR = 0.22;

/** A four-pointed spark, filled. */
function drawSpark(centre: Point, size: number): string {
  const near = size * SPARK_NEAR;
  const far = size * SPARK_FAR;
  const placeAt = (offsetX: number, offsetY: number): string =>
    `${round(centre[0] + offsetX)} ${round(centre[1] + offsetY)}`;
  const upperRight = `M${placeAt(0, -size)}C${placeAt(near, -far)} ${placeAt(far, -near)} ${placeAt(size, 0)}`;
  const lowerRight = `C${placeAt(far, near)} ${placeAt(near, far)} ${placeAt(0, size)}`;
  const lowerLeft = `C${placeAt(-near, far)} ${placeAt(-far, near)} ${placeAt(-size, 0)}`;
  const upperLeft = `C${placeAt(-far, -near)} ${placeAt(-near, -far)} ${placeAt(0, -size)}Z`;
  return `<path d="${upperRight}${lowerRight}${lowerLeft}${upperLeft}" fill="currentColor" stroke="none"></path>`;
}

// ---------- rays ----------
const RAY_SHORT = 0.62;
const RAY_OPACITY = 0.75;

/** How far a ray reaches and how it is spaced: from `inner` to `outer`, one every `step` degrees. */
interface RayReach {
  inner: number;
  outer: number;
}
interface RaySweep {
  step: number;
  from?: number;
  to?: number;
}

/** Rays with every second one short. A full circle leaves out the last ray, which would land on the first. */
function drawRays(centre: Point, reach: RayReach, sweep: RaySweep): string {
  const { inner, outer } = reach;
  const { step, from = 0, to: finish = FULL_TURN } = sweep;
  const span = finish - from;
  const count = span === FULL_TURN ? Math.round(span / step) : Math.round(span / step) + 1;
  let path = '';
  for (let index = 0; index < count; index++) {
    const degrees = from + index * step;
    const length = index % HALF ? inner + (outer - inner) * RAY_SHORT : outer;
    path += `M${getPolar(centre, inner, degrees).join(' ')}L${getPolar(centre, length, degrees).join(' ')}`;
  }
  return makeCurve(path, RAY_OPACITY);
}

// ---------- arches: the first hint ----------
const ARCH_POINT = 0.1;
const ARCH_TURN = 0.24;
const ARCH_NARROW = 0.22;
const ARCH_FADE = 0.18;
const ARCH_FIRST_OPACITY = 0.9;
const ARCH_COUNT = 3;

/** Two arcs meet at the top and turn back in a little below the springing line. */
const getArchGeometry = (radius: number): { arc: number; rise: number; drop: number; inset: number } => {
  const shift = radius * ARCH_POINT;
  const arc = radius + shift;
  return {
    arc: round(arc),
    rise: round(Math.sqrt(arc * arc - shift * shift)),
    drop: round(arc * ARCH_TURN),
    inset: round(arc * (1 - Math.sqrt(1 - ARCH_TURN * ARCH_TURN)))
  };
};

function makeArchPath(foot: ArchFoot, radius: number): string {
  const { centreX, spring, base } = foot;
  const { arc, rise, drop, inset } = getArchGeometry(radius);
  const springFoot = round(spring + drop);
  const left = `M${round(centreX - radius + inset)} ${base}V${springFoot}A${arc} ${arc} 0 0 1 ${centreX} `;
  const top = `${round(spring - rise)}A${arc} ${arc} 0 0 1 ${round(centreX + radius - inset)} ${springFoot}V${base}`;
  return left + top;
}

/** Nested pointed arches, each 22% narrower and fainter than the last. */
function drawArches(foot: ArchFoot, radius: number, count = ARCH_COUNT): string {
  let out = '';
  for (let index = 0; index < count; index++) {
    const opacity = round(ARCH_FIRST_OPACITY - index * ARCH_FADE);
    out += makeCurve(makeArchPath(foot, radius * (1 - index * ARCH_NARROW)), opacity);
  }
  return out;
}

// ---------- the floor under a gate ----------
const FLOOR_SCALES = { first: 1, second: 0.84, third: 0.66 };
const FLOOR_ROW = 7;
const FLOOR_OPACITY = 0.8;
const FLOOR_FADE = 0.2;

/** Three short lines under a gate, each narrower and fainter. `centre` is the middle of the top line. */
const drawFloor = (centre: Point, half: number): string =>
  Object.values(FLOOR_SCALES)
    .map((scale, index) => {
      const rowY = centre[1] + index * FLOOR_ROW;
      return drawLine(
        [centre[0] - half * scale, rowY],
        [centre[0] + half * scale, rowY],
        round(FLOOR_OPACITY - index * FLOOR_FADE)
      );
    })
    .join('');

// ---------- the scalloped ring: the second hint ----------
const SCALLOP_GROW = 1.06;
const SCALLOP_OPACITY = 0.85;

/** How many lobes the ring has and how wide the sideways gap is, in degrees. */
interface ScallopLobes {
  count: number;
  gap: number;
}

/** Lobes that fall within `gap` degrees of the sideways line are left out, so text can pass. */
function drawScallop(centre: Point, radius: number, lobes: ScallopLobes): string {
  const { count, gap } = lobes;
  const step = FULL_TURN / count;
  const bump = round(radius * Math.sin(Math.PI / count) * SCALLOP_GROW);
  let path = '';
  for (let index = 0; index < count; index++) {
    const from = index * step;
    const middle = ((from + step / HALF) * Math.PI) / HALF_TURN;
    if (Math.abs(Math.cos(middle)) > Math.cos((gap * Math.PI) / HALF_TURN)) continue;
    const start = getPolar(centre, radius, from).join(' ');
    const end = getPolar(centre, radius, from + step).join(' ');
    path += `M${start}A${bump} ${bump} 0 1 1 ${end}`;
  }
  return makeCurve(path, SCALLOP_OPACITY);
}

// ---------- the eight-point star: the third hint, only inside the compass ----------
const STAR_POINTS = 16;
const STAR_INNER = 0.765;
const STAR_STEP = 22.5;
const STAR_START = -90;
const STAR_OPACITY = 0.95;

function drawEightPoint(centre: Point, radius: number): string {
  let path = '';
  for (let index = 0; index < STAR_POINTS; index++) {
    const reach = index % HALF ? radius * STAR_INNER : radius;
    const [pointX, pointY] = getPolar(centre, reach, index * STAR_STEP + STAR_START);
    path += `${index ? 'L' : 'M'}${pointX} ${pointY}`;
  }
  return makeCurve(`${path}Z`, STAR_OPACITY);
}

if (typeof module !== 'undefined')
  module.exports = {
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
  };
