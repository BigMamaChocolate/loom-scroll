// caps: none
// Tapestry (art): the rules every Look shape and shape group keeps (an interlock is always whole, 20 px gutters, a big
// curve has its concentric partner, circles are square and never stretched): a curve that is concentric with a partner
// is the partner's curve plus one gutter, shares its centre and names a part of the shape; every safe area sits inside
// its part; a circle is square and has a partner. One list of faults, empty when the shape passes. Read by the recipes
// test and the shape groups (look-shape-groups.ts). Pure: no Obsidian, no DOM. Tested in Node:
// tapestry/test/art/look-shape-rules.test.js.
const { LOOK_GUTTER } = require('./look-tokens.ts');
const { PHONE_GAP } = require('./look-shape-recipes.ts');

type Rect = { x: number; y: number; w: number; h: number };
type ShapeLike = { platform: 'desktop' | 'phone'; parts: any[] };

const ROUNDING = 0.5; // (a curve or a centre may be off by half a pixel from rounding)
const EDGE = 0.01;
const PER_DIAMETER = 2; // (radii in a diameter)
const BASES = ['box', 'circle'];
const CUTS = ['bite', 'arch', 'tail'];

const isInside = (inner: Rect, outer: Rect): boolean =>
  inner.w >= 0 &&
  inner.h >= 0 &&
  inner.x >= outer.x - EDGE &&
  inner.y >= outer.y - EDGE &&
  inner.x + inner.w <= outer.x + outer.w + EDGE &&
  inner.y + inner.h <= outer.y + outer.h + EDGE;

/** The gutter a platform's shapes keep. */
const getGap = (platform: 'desktop' | 'phone'): number => (platform === 'phone' ? PHONE_GAP : LOOK_GUTTER);

/** A part's concentric curves: every ring of a group's card, or the one concentric curve of a recipe's part. */
const getRings = (part: any): any[] => part.rings || (part.concentric ? [part.concentric] : []);

/** Faults of a curve's centre against a circle partner: the same centre, and (for a bite) the circle's own radius. */
function getCentreFaults(part: any, ring: any, partner: any): string[] {
  const centre = ring.centre || (ring === part.concentric ? part.cut?.circle : null);
  if (!centre || partner.shape.kind !== 'circle') return [];
  const faults: string[] = [],
    centreX = partner.rect.x + partner.rect.w / PER_DIAMETER,
    centreY = partner.rect.y + partner.rect.h / PER_DIAMETER,
    radius = partner.shape.d / PER_DIAMETER;
  if (Math.abs(centre.x - centreX) >= ROUNDING || Math.abs(centre.y - centreY) >= ROUNDING)
    faults.push(`${part.id}: its bite is not centred on ${partner.id}`);
  const ownR = centre.r ?? ring.partnerR;
  if (Math.abs(ownR - radius) >= ROUNDING || Math.abs(ring.partnerR - radius) >= ROUNDING)
    faults.push(`${part.id}: its bite is not the size of ${partner.id}`);
  return faults;
}

/** Faults of one concentric curve: its partner is in the shape, its curve is the partner's plus the platform's
 *  gutter, and a curve round a circle shares the circle's centre and radius. */
function getConcentricFaults(part: any, ring: any, room: { byId: Map<string, any>; gap: number }): string[] {
  const { with: partnerId, r, partnerR, gutter } = ring,
    partner = room.byId.get(partnerId),
    faults: string[] = [];
  if (!partner || partnerId === part.id) return [`${part.id}: its partner ${partnerId} is not in the shape`];
  if (Math.abs(r - partnerR - gutter) >= ROUNDING) faults.push(`${part.id}: curve ${r} is not ${partnerR} + ${gutter}`);
  if (gutter !== room.gap) faults.push(`${part.id}: gutter ${gutter}, not ${room.gap}`);
  return [...faults, ...getCentreFaults(part, ring, partner)];
}

/** Faults of one part on its own: a box or a circle base, a known cut, a rect in pixels, safe areas inside it, and a
 *  circle never stretched. */
function getPartFaults(part: any): string[] {
  const faults: string[] = [],
    { rect, safe } = part;
  if (!part.shape || !BASES.includes(part.shape.kind)) faults.push(`${part.id}: base is not a box or a circle`);
  if (part.cut && !CUTS.includes(part.cut.kind)) faults.push(`${part.id}: cut is not a bite, an arch or a tail`);
  if (![rect.x, rect.y, rect.w, rect.h].every(Number.isFinite)) faults.push(`${part.id}: rect is not in pixels`);
  for (const platform of ['desktop', 'phone'])
    if (!safe || !isInside(safe[platform], rect)) faults.push(`${part.id}: ${platform} safe area outside the part`);
  if (part.shape?.kind === 'circle' && rect.w !== rect.h) faults.push(`${part.id}: a stretched circle`);
  return faults;
}

/** Every fault of a shape (a recipe or a group's board); empty when it keeps the rules. */
function getShapeFaults(shape: ShapeLike): string[] {
  const { parts } = shape,
    gap = getGap(shape.platform),
    byId = new Map(parts.map((part) => [part.id, part])),
    faults: string[] = [];
  if (byId.size !== parts.length) faults.push('part ids repeat');
  for (const part of parts) {
    faults.push(...getPartFaults(part));
    for (const ring of getRings(part)) faults.push(...getConcentricFaults(part, ring, { byId, gap }));
  }
  // every curve that meets a circle names it (concentric, one gutter apart)
  const named = new Set(parts.flatMap((part) => getRings(part).map((ring) => ring.with)));
  if (parts.length > 1)
    for (const circle of parts.filter((part) => part.shape?.kind === 'circle'))
      if (!named.has(circle.id)) faults.push(`${circle.id}: a circle alone`);
  return faults;
}

if (typeof module !== 'undefined') module.exports = { getGap, getRings, getShapeFaults };
