// caps: none
// Tapestry (pure): Home, where a "Sample" stamp sits on its card. The stamp is laid over a corner of the card, out of
// its flow (home-look-samples.css). One rule for every card: the first free place of top right (12 px in from the top
// and the side), top left (the same), top middle, bottom middle. A place is free when the whole stamp is on the card's
// own shape (its corners, curves and bites: the point test of getLookInside) and clear of the round "..." picture
// button (and any other box in `taken`). So the stamp never shares a corner with that button, a card with no top right
// (the L, the horn, a circle) is handled by the same rule, and nothing else is special.
// Pure: boxes in, a place out. Tested in Node: tapestry/test/home/home-pill-place.test.js.

/** How far the stamp sits from the top and from the side of its corner, in px. Source: the inset most sample cards drew
 *  it at before this rule (home-look-samples.css: top 12 px, right 12 px). */
const STAMP_INSET = 12;
const HALF = 2;
/** Points of the stamp tested against the card's shape: its four corners (a hair in) and its middle. */
const EDGE = 1;

type Box = { x: number; y: number; w: number; h: number };
type Place = { name: 'right' | 'left' | 'top' | 'bottom'; x: number; y: number };
type Look = {
  card: { w: number; h: number };
  pill: { w: number; h: number };
  taken: Box[];
  /** True when the point is on the card's real shape; every point is when left out. */
  isInside?: (x: number, y: number) => boolean;
};

/** @returns the places to try, best first, as the stamp's top left in the card's px */
function getPlaces(card: Look['card'], pill: Look['pill']): Place[] {
  const middle = (card.w - pill.w) / HALF;
  return [
    { name: 'right', x: card.w - STAMP_INSET - pill.w, y: STAMP_INSET },
    { name: 'left', x: STAMP_INSET, y: STAMP_INSET },
    { name: 'top', x: middle, y: STAMP_INSET },
    { name: 'bottom', x: middle, y: card.h - STAMP_INSET - pill.h }
  ];
}

const isTouching = (place: Place, pill: Look['pill'], box: Box): boolean =>
  place.x <= box.x + box.w && place.x + pill.w >= box.x && place.y <= box.y + box.h && place.y + pill.h >= box.y;

function isOnShape(place: Place, pill: Look['pill'], isInside?: Look['isInside']): boolean {
  if (!isInside) return true;
  const right = place.x + pill.w - EDGE,
    bottom = place.y + pill.h - EDGE;
  return [
    [place.x + EDGE, place.y + EDGE],
    [right, place.y + EDGE],
    [place.x + EDGE, bottom],
    [right, bottom],
    [place.x + pill.w / HALF, place.y + pill.h / HALF]
  ].every(([across, down]) => isInside(across, down));
}

/** @param look the card's size, the stamp's size, the boxes it keeps off (in the card's px), the shape's point test
 *  @returns the first free place; the top right when none is free */
function getStampPlace(look: Look): Place {
  const places = getPlaces(look.card, look.pill);
  const free = places.find(
    (place) =>
      isOnShape(place, look.pill, look.isInside) && !look.taken.some((box) => isTouching(place, look.pill, box))
  );
  return free ?? places[0];
}

if (typeof module !== 'undefined') module.exports = { getStampPlace, STAMP_INSET };
