// caps: none
// Tapestry (pure): the two numbers Look 2's scroll motion needs from the placement code. Tested in Node:
// tapestry/test/home/home-look-motion.test.js. The motion itself is css (home-look-motion.css); the board's numbers
// are in design-pack\look2\make-look.js (DRIFT and the .row rules).

/** How far a picture drifts each way over its row (px). The board had 34; raised to 64 (the user, 2026-11-09: too
 * subtle). The css keyframes (tp-l2-drift) carry the same number. */
const ART_DRIFT = 64;

/** The cascade slot of the part at `index` in its row: the head is slot 0, so the first part is 1 (css: 30 px each). */
function getSlotOrder(index: number): number {
  return index + 1;
}

/** Where a picture is drawn in its window so its edge never shows: from the drift above to the drift below. */
function getArtCover({ w, h }: { w: number; h: number }): { top: number; width: number; height: number } {
  return { top: -ART_DRIFT, width: w, height: h + ART_DRIFT + ART_DRIFT };
}

type TuckRect = { x: number | string; y: number | string; w: number | string; h: number | string };
type TuckPart = { rect: TuckRect; bite?: { x: number; y: number; r: number } };
const HALF = 2;

// whether a point (row px) is inside a part's bite
function isInBite(part: TuckPart, left: number, top: number): boolean {
  const bite = part.bite;
  if (!bite) return false;
  return Math.hypot(left - (Number(part.rect.x) + bite.x), top - (Number(part.rect.y) + bite.y)) <= bite.r;
}

/** Each part that sits in another part's bite (the circle under the lead picture): the index of that host and how far
 *  below the host's top it starts (px), so it can enter with its host instead of on its own, later. null otherwise. */
function getTucks(parts: TuckPart[]): Array<{ host: number; drop: number } | null> {
  return parts.map((part, index) => {
    const rect = part.rect;
    if (typeof rect.w !== 'number') return null; // (the narrow column: each part enters on its own)
    const middleLeft = Number(rect.x) + Number(rect.w) / HALF,
      middleTop = Number(rect.y) + Number(rect.h) / HALF;
    const host = parts.findIndex((other, otherIndex) => otherIndex !== index && isInBite(other, middleLeft, middleTop));
    return host < 0 ? null : { host, drop: Math.max(0, Number(rect.y) - Number(parts[host].rect.y)) };
  });
}

if (typeof module !== 'undefined') module.exports = { ART_DRIFT, getSlotOrder, getArtCover, getTucks };
