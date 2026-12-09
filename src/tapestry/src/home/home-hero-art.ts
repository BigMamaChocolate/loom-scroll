// caps: none
// Tapestry (view): Work Home, Look 2 hero: the small svg drawings of the hero as strings (pure, tested in Node).
// The Motion board's hero line art (design-pack/look2/make-look.js, rowStart): corner lines, the disc's ring.
const { drawDot, drawSpark } = require('../art/look-parts.ts');

const FRAME = { size: 320, ringRadius: 144, sparkTop: 16, sparkSize: 12 };
const CORNER = {
  size: 200,
  near: 20,
  far: 150,
  inner: 32,
  sparkSize: 7,
  dotSize: 1.6,
  outerPath: 'M20 150V48A28 28 0 0 1 48 20H150',
  innerPath: 'M32 96V60A28 28 0 0 1 60 32H96'
};
const HALF = 2;

/** The ring and spark round the clock disc. */
function getHeroFrameSvg(): string {
  const { size, ringRadius, sparkTop, sparkSize } = FRAME;
  const middle = size / HALF;
  const ring = `<circle cx="${middle}" cy="${middle}" r="${ringRadius}" fill="none"/>`;
  const spark = drawSpark([middle, sparkTop], sparkSize);
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${ring}${spark}</svg>`;
}

/** The corner line art on the landing panel; it fades out as the panel collapses. */
function getHeroCornerSvg(): string {
  const { size, near, far, inner, sparkSize, dotSize } = CORNER;
  return [
    `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">`,
    `<path d="${CORNER.outerPath}" stroke-opacity=".7"/>`,
    `<path d="${CORNER.innerPath}" stroke-opacity=".45"/>`,
    `${drawSpark([near, far], sparkSize)}${drawSpark([far, near], sparkSize)}${drawDot([inner, inner], dotSize)}</svg>`
  ].join('');
}

if (typeof module !== 'undefined') module.exports = { getHeroFrameSvg, getHeroCornerSvg };
