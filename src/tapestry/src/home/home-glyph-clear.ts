// caps: none
// Tapestry (view): Home, Look 2: where a card's line-art glyph may sit. The glyph is drawn at a fixed spot (the Verbal
// card's halo at the right end, a centred motif on the rest), which ignores the card's words; when a title wraps or the
// card is narrower than the board's, the glyph lands on them. Design laws: nothing overlaps, line work goes only where
// no text competes with it, words and buttons keep 20 px clear. So the glyph keeps GLYPH_CLEAR from every block of
// words or buttons: it stays where it is when it is clear, else it moves to the nearest spot that is, and when the card
// has none at its size the glyph is left out (null). Pure: boxes in, a move out.
// Tested in Node: tapestry/test/home/home-glyph-clear.test.js.

/** The room a glyph keeps from the card's words and buttons, in px (design law: words and buttons keep 20 px clear). */
const GLYPH_CLEAR = 20;
/** What a glyph keeps beyond GLYPH_CLEAR, in px: the line work slides on scroll (a fraction of a px at rest), so
 *  a glyph placed at exactly 20 px would measure 19.5. */
const REST_PAD = 1;
/** How far a moved glyph keeps from the card's own edge, in px (design law: 20 px from a curved edge). */
const EDGE = 20;
/** An edge this near an anchor (px) is on it; a clear glyph this near one (px) is nudged onto it. */
const ALIGNED = 0.5;
const NUDGE_REACH = 8;
/** The grid the search for a free spot walks, in px. */
const STEP = 10;
/** The glyph's ring is tested at this many points round it against the card's shape. */
const RING_POINTS = 8;
const HALF = 2;
const FULL_TURN = Math.PI * HALF;

type Box = { x: number; y: number; w: number; h: number };
type Move = { dx: number; dy: number };
type Look = {
  glyph: Box;
  card: { w: number; h: number };
  words: Box[];
  /** True when the point is in the card's real shape (its corners, clip and bite); every point is when left out. */
  isInside?: (x: number, y: number) => boolean;
  /** Across positions (in the card's px) line art lines up with: the text block's left edge, middle and right edge, the
   *  card's inner right edge and its middle. A moved glyph puts its left edge, middle or right edge on one when a clear
   *  spot has it. None: any clear spot. */
  anchors?: number[];
};

/** @returns the space between two boxes (the straight distance between their nearest edges), below zero when they
 *  overlap */
function getBoxGap(first: Box, second: Box): number {
  const across = Math.max(second.x - (first.x + first.w), first.x - (second.x + second.w), 0),
    down = Math.max(second.y - (first.y + first.h), first.y - (second.y + second.h), 0);
  return across === 0 && down === 0 && isOverlapping(first, second) ? -1 : Math.hypot(across, down);
}

const isOverlapping = (first: Box, second: Box): boolean =>
  first.x < second.x + second.w &&
  second.x < first.x + first.w &&
  first.y < second.y + second.h &&
  second.y < first.y + first.h;

const isClearOfWords = (glyph: Box, words: Box[]): boolean =>
  words.every((box) => getBoxGap(glyph, box) >= GLYPH_CLEAR + REST_PAD);

// True when the ring inscribed in the box lies in the card's shape.
function isRingInside(glyph: Box, isInside: (x: number, y: number) => boolean): boolean {
  for (let index = 0; index < RING_POINTS; index++) {
    const angle = (index / RING_POINTS) * FULL_TURN;
    const pointX = glyph.x + glyph.w / HALF + (Math.cos(angle) * glyph.w) / HALF,
      pointY = glyph.y + glyph.h / HALF + (Math.sin(angle) * glyph.h) / HALF;
    if (!isInside(pointX, pointY)) return false;
  }
  return true;
}

/** True for a glyph that is composed with its card by design, so it is never moved or left out: the thin notes' rings
 *  (they sit round their words; not on the desktop page, `isDesktop`, where their title starts top left and runs
 *  across the ornament: there the ring keeps clear of the words like any glyph), the circle's orbit rings (drawn
 *  centred in the round card, no words) and a project cover's halo (centred above its name, its stem running
 *  down to it). */
function isGlyphComposed(glyph: { symbol: string; isCover: boolean; isDesktop?: boolean }): boolean {
  return (glyph.symbol === 'thin' && !glyph.isDesktop) || glyph.symbol === 'orbit' || glyph.isCover;
}

/** @returns each block's start and end along one axis */
function getSpans(words: Box[], axis: 'x' | 'y'): Array<[number, number]> {
  return words.map((box) => (axis === 'x' ? [box.x, box.x + box.w] : [box.y, box.y + box.h]));
}

/** @param place the glyph's own start, its size and the card's size along one axis, and the words' spans
 *  @returns the starts the search tries along one axis: the 10 px grid, where the glyph is now (so an axis that needs
 *  no move keeps its exact place, a centred glyph stays centred), and the spots that touch the clear line of each
 *  block of words (so a moved glyph sits exactly GLYPH_CLEAR from them, not up to a grid step further) */
function getSpots(place: { own: number; size: number; room: number; words: Array<[number, number]> }): number[] {
  const { own, size, room, words } = place;
  const spots = [own];
  for (let step = EDGE; step + size <= room - EDGE; step += STEP) spots.push(step);
  for (const [begin, end] of words) spots.push(end + GLYPH_CLEAR + REST_PAD, begin - GLYPH_CLEAR - REST_PAD - size);
  return spots.filter((spot) => spot >= EDGE && spot + size <= room - EDGE);
}

/** @param look the glyph's box, the card's size, the boxes of its words and buttons (all in the card's px)
 *  @returns how far to move the glyph: none when it is already clear of the words and its ring is in the card's shape
 *  (a notch can leave a clear glyph half outside it); else the shortest move to a spot inside the card that keeps
 *  GLYPH_CLEAR from every word; null when the card has no such spot (the glyph is left out) */
function getGlyphMove(look: Look): Move | null {
  const { glyph, card, words, anchors = [], isInside } = look;
  if (isClearOfWords(glyph, words) && (!isInside || isRingInside(glyph, isInside))) return getNudge(look);
  const lefts = getSpots({ own: glyph.x, size: glyph.w, room: card.w, words: getSpans(words, 'x') }),
    tops = getSpots({ own: glyph.y, size: glyph.h, room: card.h, words: getSpans(words, 'y') });
  const alignedLefts = getAlignedLefts(glyph.w, anchors, card.w);
  // (a spot on a text anchor first; none of them clear: the nearest clear spot, so the glyph is never left out for it)
  return (alignedLefts.length && findNearestMove(look, alignedLefts, tops)) || findNearestMove(look, lefts, tops);
}

/** A clear glyph a few px off a text anchor (its left edge, middle or right edge nearly on one) is moved onto it,
 *  across only, when it stays clear of the words, 20 px from the card's edges and in the card's shape; one already
 *  on an anchor, or far from every one, stays. @returns the move (none when it stays) */
function getNudge(look: Look): Move {
  const { glyph, card, words, isInside, anchors = [] } = look;
  const still = { dx: 0, dy: 0 };
  const gaps = anchors.flatMap((anchor) =>
    [glyph.x, glyph.x + glyph.w / HALF, glyph.x + glyph.w].map((edge) => anchor - edge)
  );
  if (gaps.some((gap) => Math.abs(gap) < ALIGNED)) return still;
  const near = gaps
    .filter((gap) => Math.abs(gap) <= NUDGE_REACH)
    .sort((first, second) => Math.abs(first) - Math.abs(second));
  for (const across of near) {
    const placed = { ...glyph, x: glyph.x + across };
    const isRoomy = placed.x >= EDGE && placed.x + placed.w <= card.w - EDGE;
    const isFree = isClearOfWords(placed, words) && (!isInside || isRingInside(placed, isInside));
    if (isRoomy && isFree) return { dx: across, dy: 0 };
  }
  return still;
}

/** @returns the starts across that put the glyph's left edge, middle or right edge on an anchor, inside the card with
 *  its edge room */
function getAlignedLefts(size: number, anchors: number[], room: number): number[] {
  return anchors
    .flatMap((anchor) => [anchor, anchor - size / HALF, anchor - size])
    .filter((spot) => spot >= EDGE && spot + size <= room - EDGE);
}

/** @returns the shortest move to one of these starts across and down that is clear of the words and inside the card's
 *  shape; null when none is */
function findNearestMove(look: Look, lefts: number[], tops: number[]): Move | null {
  const { glyph, words, isInside } = look;
  let best: Move | null = null;
  for (const top of tops) {
    for (const left of lefts) {
      const placed = { x: left, y: top, w: glyph.w, h: glyph.h };
      const move = { dx: left - glyph.x, dy: top - glyph.y };
      if (best && Math.hypot(move.dx, move.dy) >= Math.hypot(best.dx, best.dy)) continue;
      if (!isClearOfWords(placed, words) || (isInside && !isRingInside(placed, isInside))) continue;
      best = move;
    }
  }
  return best;
}

/** The rows (px apart) and the steps across the shown span is read at: a row of the glyph's band is read at each. */
const SPAN_ROW = 4;

/** @returns how far across the card (left, right, in its px) the card shows over the rows of a band, read from its real
 *  shape: the rightmost of the rows' left edges and the leftmost of their right edges, so a glyph centred between them
 *  has the card's shape on both sides on every row it covers. A card with a neighbour's bite or its own tail under a
 *  card beside it shows less than its box; one with neither shows all of it. null when no row of the band is in it. */
function getShownSpan(
  isInside: (x: number, y: number) => boolean,
  card: { w: number; h: number },
  band: { top: number; bottom: number }
): { left: number; right: number } | null {
  let left = 0,
    right = card.w,
    isSeen = false;
  for (let rowY = band.top; rowY <= band.bottom + SPAN_ROW; rowY += SPAN_ROW) {
    const row = Math.min(Math.max(rowY, 0), band.bottom, card.h);
    let first = 0;
    while (first < card.w && !isInside(first, row)) first++;
    if (first >= card.w) continue;
    let last = card.w;
    while (last > first && !isInside(last, row)) last--;
    isSeen = true;
    left = Math.max(left, first);
    right = Math.min(right, last);
  }
  return isSeen && right > left ? { left, right } : null;
}

/** A glyph left where it is, or moved, on a card that a neighbour bites into: moved across so it is centred on what
 *  shows of the card over its own rows (getShownSpan), when it keeps its clearance from the words and its ring stays in
 *  the card's shape and 20 px from its edges there; else the move as it was. Pure: boxes in, a move out. */
function getRecentredMove(look: Look, move: Move | null): Move | null {
  const { glyph, card, words, isInside } = look;
  if (!move || !isInside) return move;
  const now = { ...glyph, x: glyph.x + move.dx, y: glyph.y + move.dy },
    span = getShownSpan(isInside, card, { top: now.y, bottom: now.y + now.h });
  if (!span) return move;
  const placed = { ...now, x: span.left + (span.right - span.left - now.w) / HALF };
  const isRoomy = placed.x >= EDGE && placed.x + placed.w <= card.w - EDGE;
  if (Math.abs(placed.x - now.x) < ALIGNED || !isRoomy) return move;
  return isClearOfWords(placed, words) && isRingInside(placed, isInside)
    ? { dx: move.dx + placed.x - now.x, dy: move.dy }
    : move;
}

/** The phone's glyph: centred across the card and down the empty area between the header row and the first words below
 *  it, GLYPH_CLEAR from both. Pure: boxes in, a move out.
 *  @param look the glyph's box, the card's size, the boxes of its words, and where the header row ends (all in px)
 *  @returns the move that centres the glyph, or null when the area is too short for it or its ring leaves the card's
 *  shape (the glyph is left out). `area` is the span across the card the glyph is centred in (the whole card width
 *  when left out; an L-shaped card's top arm, its words and Now's notch being to the right of it) */
function getCentredMove(
  look: Look & { headerBottom: number; area?: { left: number; right: number }; isOnShown?: boolean }
): Move | null {
  const { glyph, card, words, headerBottom, isInside, isOnShown } = look;
  let area = look.area ?? { left: 0, right: card.w };
  // (only the words over the glyph's own column count: a neighbour's box beside the area does not shorten it)
  const below = words.filter((box) => box.y >= headerBottom && box.x < area.right && box.x + box.w > area.left),
    top = headerBottom + GLYPH_CLEAR,
    bottom = below.length ? Math.min(...below.map((box) => box.y)) - GLYPH_CLEAR : card.h - EDGE;
  if (bottom - top < glyph.h) return null;
  // (a card with a bite or a tail under its neighbour is centred on what shows of it across the glyph's own rows)
  if (isOnShown && isInside && !look.area) {
    const downFrom = top + (bottom - top - glyph.h) / HALF;
    area = getShownSpan(isInside, card, { top: downFrom, bottom: downFrom + glyph.h }) ?? area;
  }
  const placed = {
    x: area.left + (area.right - area.left - glyph.w) / HALF,
    y: top + (bottom - top - glyph.h) / HALF,
    w: glyph.w,
    h: glyph.h
  };
  if (!isClearOfWords(placed, words) || (isInside && !isRingInside(placed, isInside))) return null;
  return { dx: placed.x - glyph.x, dy: placed.y - glyph.y };
}

if (typeof module !== 'undefined')
  module.exports = {
    getGlyphMove,
    getCentredMove,
    getShownSpan,
    getRecentredMove,
    getBoxGap,
    isGlyphComposed,
    isClearOfWords,
    isRingInside,
    GLYPH_CLEAR,
    GLYPH_EDGE: EDGE,
    GLYPH_STEP: STEP
  };
