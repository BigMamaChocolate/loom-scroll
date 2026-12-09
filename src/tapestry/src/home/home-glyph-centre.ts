// caps: none
// Tapestry (pure): Home, where a drawn glyph's centre is. The slow glyph motion (home-glyph-motion.css) turns some
// parts about the whole glyph, and a glyph is not always at the middle of its svg (a project cover draws it 160 px
// down, the placed cards off to a side). The rule: the glyph's centre is the point most of its circles share (its main
// ring, its dotted ring, its centre dot); when two points tie (the twin) the one nearest the mean of all circle centres
// wins. Tested in Node: tapestry/test/home/home-glyph-centre.test.js.

type Centre = { x: number; y: number };
type Tally = Centre & { count: number };

const CIRCLE = /<circle\b[^>]*>/g;
const getNumber = (tag: string, name: string): number => Number((tag.match(new RegExp(` ${name}="([^"]*)"`)) || [])[1]);

/** The cx, cy of every circle in the drawing. */
function getCircleCentres(markup: string): Centre[] {
  const centres = (markup.match(CIRCLE) || []).map((tag) => ({ x: getNumber(tag, 'cx'), y: getNumber(tag, 'cy') }));
  return centres.filter((centre) => !Number.isNaN(centre.x) && !Number.isNaN(centre.y));
}

/** How many circles share each centre. */
function getTallies(centres: Centre[]): Tally[] {
  const tallies = new Map<string, Tally>();
  for (const centre of centres) {
    const key = `${centre.x},${centre.y}`;
    const seen = tallies.get(key);
    if (seen) seen.count++;
    else tallies.set(key, { ...centre, count: 1 });
  }
  return [...tallies.values()];
}

/** The glyph's centre in the drawing's own units, or null when it draws no circle. @param markup the drawn svg */
function getGlyphCentre(markup: string): Centre | null {
  const centres = getCircleCentres(markup);
  if (!centres.length) return null;
  const meanX = centres.reduce((sum, centre) => sum + centre.x, 0) / centres.length;
  const meanY = centres.reduce((sum, centre) => sum + centre.y, 0) / centres.length;
  const getGap = (point: Centre): number => Math.hypot(point.x - meanX, point.y - meanY);
  const best = getTallies(centres).sort(
    (first, second) => second.count - first.count || getGap(first) - getGap(second)
  )[0];
  return { x: best.x, y: best.y };
}

if (typeof module !== 'undefined') module.exports = { getGlyphCentre };
