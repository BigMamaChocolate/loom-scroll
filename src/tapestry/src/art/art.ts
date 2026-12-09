// caps: none
/*
 * Work Home line art, no Obsidian in it (tested in Node: test/art/art.test.js). The seed, the motif family of each card
 * type (WH_MOTIF, with WH_ORN naming the families that have a small ornament: the labels pick from them) and the
 * scalloped frill round a word. Every drawer returns an SVG string that is aria-hidden, uses currentColor only, has a
 * 1.1 px stroke, and is the same for the same size.
 *  getWhSeed(text) -> 32-bit int
 *  data-art on the <svg> says what it is.
 */

const WH_ART_STROKE = 1.1;
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;
const ROUND_STEP = 100;
const TWO = 2;

// FNV-1a
function getWhSeed(source) {
  let hash = FNV_OFFSET;
  const text = String(source === null || source === undefined ? '' : source);
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}
const getWhN = (value) => String(Math.round(value * ROUND_STEP) / ROUND_STEP);

// ---------- the families that have a small ornament (the labels pick from these) ----------
const WH_ORN = {
  crosshair: true,
  flower: true,
  stack: true,
  burst: true,
  clover: true,
  cloverRing: true,
  star4: true,
  star8: true,
  ticks: true,
  dots: true,
  touch2: true,
  dotsEdge: true,
  archDots: true,
  overlap2: true
};

// ---------- the motif family of each card type (work-cards-build.md section 1); the seed picks the variant ----------
const WH_MOTIF = {
  meeting: 'crosshair',
  recap: 'flower',
  loop: 'stack',
  resurfaced: 'burst',
  handme: 'clover',
  dealer: 'ticks',
  guess: 'star4',
  filler: 'construction',
  draft: 'dots',
  twonotes: 'touch2',
  thread: 'dotsEdge',
  thin: 'archDots',
  explain: 'star8',
  person: 'cloverRing',
  contra: 'overlap2',
  word: 'flower'
};

// A scalloped ring round a word: a stadium of w x h whose outline is a row of small half circles bulging outward. It is
// a ring AROUND the text box, never through it; the caller sizes it to the box plus the bump depth. Same size = same
// drawing.
const FRILL_MIN = { width: 40, height: 24 };
const FRILL_DEFAULT = { width: 120, height: 60 };
const FRILL_BUMP_MAX = 8;
const FRILL_BUMP_SHARE = 5;
const FRILL_MIN_BUMPS = 8;
const FRILL_BUMP_GAP = 2.1;
function getWhArtFrill(width, height) {
  const outerWidth = Math.max(FRILL_MIN.width, width || FRILL_DEFAULT.width),
    outerHeight = Math.max(FRILL_MIN.height, height || FRILL_DEFAULT.height);
  const bump = Math.min(FRILL_BUMP_MAX, outerHeight / FRILL_BUMP_SHARE),
    rho = (outerHeight - TWO * bump) / TWO,
    straight = outerWidth - TWO * bump - TWO * rho; // the ring's centreline: a stadium inset by one bump
  const length = TWO * straight + TWO * Math.PI * rho,
    count = Math.max(FRILL_MIN_BUMPS, Math.round(length / (bump * FRILL_BUMP_GAP))),
    step = length / count;
  const getPosition = (along) => {
    // a point on the centreline, clockwise from the left end of the top edge
    let rest = ((along % length) + length) % length;
    if (rest < straight) return [bump + rho + rest, bump];
    rest -= straight;
    if (rest < Math.PI * rho) {
      const angle = -Math.PI / TWO + rest / rho;
      return [bump + rho + straight + rho * Math.cos(angle), bump + rho + rho * Math.sin(angle)];
    }
    rest -= Math.PI * rho;
    if (rest < straight) return [bump + rho + straight - rest, bump + TWO * rho];
    rest -= straight;
    const angle = Math.PI / TWO + rest / rho;
    return [bump + rho + rho * Math.cos(angle), bump + rho + rho * Math.sin(angle)];
  };
  const start = getPosition(0);
  let payload = `M${getWhN(start[0])} ${getWhN(start[1])}`;
  for (let index = 1; index <= count; index++) {
    const part = getPosition(index * step),
      before = getPosition((index - 1) * step),
      chord = Math.hypot(part[0] - before[0], part[1] - before[1]);
    payload += `A${getWhN(chord / TWO)} ${getWhN(chord / TWO)} 0 0 1 ${getWhN(part[0])} ${getWhN(part[1])}`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${getWhN(outerWidth)} ${getWhN(outerHeight)}" fill="none" ` +
    `stroke="currentColor" stroke-width="${WH_ART_STROKE}" stroke-linecap="round" stroke-linejoin="round" ` +
    `aria-hidden="true" focusable="false" data-art="ornament"><path d="${payload}Z"/></svg>`
  );
}

if (typeof module !== 'undefined')
  module.exports = {
    getWhSeed,
    WH_MOTIF,
    WH_ORN,
    WH_ART_STROKE,
    getWhArtFrill
  };
