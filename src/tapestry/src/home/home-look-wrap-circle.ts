// caps: none
// Tapestry (pure): Home, Look 2: which cards wrap a round corner circle (the circle sits in the card's bite or hole).
// The owner (2026-12-11): a card that wraps a circle with a glyph in it draws no glyph of its own.
// Tested in Node: tapestry/test/home/home-look-wrap-circle.test.js.
//   getWrappedCircles(parts) -> for each part, the ids of the round parts that sit in its bite or holes
//   getWrappedItems(items, item) -> the items of the circles one item wraps (items: { row, part, el }, the phone's)
import type { PlacedPart } from '../types/look-pack';

const HALF = 2;

/** Whether every corner of the part is half its short side or more: a circle. */
function isRound(part: PlacedPart): boolean {
  const { w, h } = part.rect;
  if (typeof w !== 'number' || typeof h !== 'number') return false;
  const radius = Math.min(w, h) / HALF;
  return !!part.r && part.r.length > 0 && part.r.every((corner) => corner >= radius);
}

/** The circles a part wraps, as the bites and holes of the part that hold the middle of a round part. */
function getCirclesIn(part: PlacedPart, parts: PlacedPart[]): string[] {
  const { x: partLeft, y: partTop } = part.rect;
  const rings = [...(part.bite ? [part.bite] : []), ...(part.motif?.holes ?? [])];
  if (!rings.length || typeof partLeft !== 'number' || typeof partTop !== 'number') return [];
  return parts
    .filter((other) => other !== part && isRound(other))
    .filter((other) => {
      const middleLeft = Number(other.rect.x) + Number(other.rect.w) / HALF,
        middleTop = Number(other.rect.y) + Number(other.rect.h) / HALF;
      return rings.some(
        (ring) => Math.hypot(middleLeft - (partLeft + ring.x), middleTop - (partTop + ring.y)) <= ring.r
      );
    })
    .map((other) => other.id);
}

/** For each part of a row (same order), the ids of the circles it wraps (none: an empty list). */
function getWrappedCircles(parts: PlacedPart[]): string[][] {
  return parts.map((part) => getCirclesIn(part, parts));
}

type Item = { row: string; part: PlacedPart & { group?: string } };

/** The circles a placed item wraps among the items of its row and group (the same board). */
function getWrappedItems<Each extends Item>(items: Each[], item: Each): Each[] {
  const peers = items.filter((each) => each.row === item.row && each.part.group === item.part.group),
    wrapped = getWrappedCircles(peers.map((each) => each.part))[peers.indexOf(item)] ?? [];
  return peers.filter((each) => wrapped.includes(each.part.id));
}

if (typeof module !== 'undefined') module.exports = { getWrappedCircles, getWrappedItems };
