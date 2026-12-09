// caps: none
// Tapestry (view): Home, which card goes in which part of a phone Runner Motif (user, 2026-11-09: the text box and its
// curved partner never came back). A photo post needs a part at least MEDIA_MIN_H tall (else its button row is cut off,
// home-phone-motif-rules.ts), a word-only card needs a part no taller than the template card; so the cards are placed
// by what they need, a photo card in a tall part and a word-only card in a short one, rather than in the order they
// came. A card that finds no part of its kind takes the next free part (the template rules then leave the tide plain,
// as before); a part left over has no card (it is a tile). A part at the main height (B2) is a tall part: a media card
// there has the room the plain media card has. Pure: no Obsidian, no DOM.
//   getCardAtPartBy({ partHeights, hasPhoto, isTextBox?, mainH? }) -> for each part, the index of its card, or -1
// Tested in Node: tapestry/test/home/home-phone-motif-assign.test.js.
const { MEDIA_MIN_H } = require('./home-phone-motif-rules.ts');
const { writeOutline } = require('../art/look-motif-board.ts');
const { getMotifWordsPadding } = require('../art/look-motif-mask.ts');

/** Whether a part is tall enough for a photo post: the old minimum, or the main height the Motif is laid out at. */
const isTallPart = (height: number, mainH?: number): boolean =>
  height >= MEDIA_MIN_H || (mainH !== undefined && Math.abs(height - mainH) <= 1);

type SeatArgs = { partHeights: number[]; hasPhoto: boolean[]; isTextBox?: boolean[]; mainH?: number };

/** The same, with the main height a phone Motif is laid out at (a part that tall holds a photo post). */
function getCardAtPartBy({ partHeights, hasPhoto, isTextBox = [], mainH }: SeatArgs): number[] {
  const atPart = partHeights.map(() => -1),
    isTall = (part: number) => isTallPart(partHeights[part], mainH),
    // (a tall part that is the text box comes after the other tall parts: it is the one a word-only card may fill)
    getTextBoxLast = (first: number, second: number) => Number(!!isTextBox[first]) - Number(!!isTextBox[second]),
    parts = partHeights.map((_, part) => part),
    cards = hasPhoto.map((_, card) => card),
    place = (cardList: number[], partList: number[]) => {
      for (const part of partList) {
        const card = cardList.shift();
        if (card !== undefined) atPart[part] = card;
      }
    },
    photoCards = cards.filter((card) => hasPhoto[card]),
    plainCards = cards.filter((card) => !hasPhoto[card]);
  place(photoCards, parts.filter(isTall).sort(getTextBoxLast));
  place(
    plainCards,
    parts.filter((part) => !isTall(part))
  );
  const free = parts.filter((part) => atPart[part] < 0);
  place(
    [...photoCards, ...plainCards].sort((first, second) => first - second),
    free
  );
  return atPart;
}

/** How much a card is wanted in the text box: lower is first. */
const RANK = { textBox: 0, bare: 1, standIn: 2 };

type SeatCard = { hasOwnPicture: boolean; hasStandIn: boolean; isTextBox: boolean };
type SeatPart = { h: number; isTextBox?: boolean };

/** The card for the text box: a text box family card with no picture of its own first, then a card with no picture at
 *  all, then one that has only a stand-in picture (it gives the stand-in up); -1 when every card has its own. */
function getTextBoxCard(cards: SeatCard[]): number {
  const free = cards.map((card, slot) => slot).filter((slot) => !cards[slot].hasOwnPicture),
    getRank = (slot: number) =>
      cards[slot].isTextBox ? RANK.textBox : cards[slot].hasStandIn ? RANK.standIn : RANK.bare;
  return free.length ? free.reduce((best, slot) => (getRank(slot) < getRank(best) ? slot : best)) : -1;
}

/** The whole seating of a phone Motif: its text box part always holds a word-only card (the bright tone); the other
 *  cards take the other parts by what they need; a stand-in Art picture is kept only when another part is tall enough
 *  for a photo post (else it is dropped, and that tide has no full art card). null when the Motif cannot be used: no
 *  text box part, no card that can be word-only, or a card with its own picture and no tall part left for it.
 *  atPart[part] is the card index (-1 for none); keepsArt[card] whether a stand-in picture stays. */
function getMotifSeating(
  parts: SeatPart[],
  cards: SeatCard[],
  mainH?: number
): { atPart: number[]; keepsArt: boolean[] } | null {
  const boxPart = parts.findIndex((part) => part.isTextBox),
    boxCard = getTextBoxCard(cards);
  if (boxPart < 0 || boxCard < 0) return null;
  const others = cards.map((_, slot) => slot).filter((slot) => slot !== boxCard),
    otherParts = parts.map((_, slot) => slot).filter((slot) => slot !== boxPart),
    tallCount = otherParts.filter((slot) => isTallPart(parts[slot].h, mainH)).length,
    ownCount = others.filter((slot) => cards[slot].hasOwnPicture).length;
  if (ownCount > tallCount) return null;
  let room = tallCount - ownCount;
  const keepsArt = cards.map(() => false);
  for (const slot of others)
    if (cards[slot].hasStandIn && !cards[slot].hasOwnPicture && room > 0) {
      keepsArt[slot] = true;
      room--;
    }
  const seated = getCardAtPartBy({
      partHeights: otherParts.map((slot) => parts[slot].h),
      hasPhoto: others.map((slot) => cards[slot].hasOwnPicture || keepsArt[slot]),
      mainH
    }),
    atPart = parts.map(() => -1);
  atPart[boxPart] = boxCard;
  otherParts.forEach((slot, index) => {
    atPart[slot] = seated[index] >= 0 ? others[seated[index]] : -1;
  });
  return { atPart, keepsArt };
}

const HALF = 2;
type Box = { x: number; y: number; w: number; h: number };
type SeatedPart = {
  rect: Box;
  safe?: Box;
  isTextBox: boolean;
  hasCard: boolean;
  isMedia?: boolean;
  hasPicture?: boolean;
};

/** Whether a phone Motif has a word-only card in its text box part (not a media card, not a card on a picture). A
 *  curved card with no such partner is not drawn as a Motif: it is a normal card. */
const hasTextBoxCard = (parts: SeatedPart[]): boolean =>
  parts.some((part) => part.isTextBox && part.hasCard && !part.isMedia && !part.hasPicture);

const PLAIN_GAP = 28;

/** Phone: which parts of a Motif meet the text box part (share an edge with it within `gap`, or overlap it: the
 *  interlock). Only a part that meets it keeps its curved outline; the others are normal cards. The text box part
 *  itself is true. Rects are the board's, so the decision needs no outline. */
function getMeetsTextBox(rects: Box[], boxIndex: number, gap: number): boolean[] {
  const box = rects[boxIndex],
    getReach = (one: [number, number], other: [number, number]) =>
      Math.min(one[0] + one[1], other[0] + other[1]) - Math.max(one[0], other[0]);
  return rects.map((rect, index) => {
    if (index === boxIndex) return true;
    if (!box) return false;
    const across = getReach([rect.x, rect.w], [box.x, box.w]),
      down = getReach([rect.y, rect.h], [box.y, box.h]);
    return (across > 0 && down >= -gap - 1) || (down > 0 && across >= -gap - 1);
  });
}

type BoardPart = { rect: Box; isTextBox: boolean; isCircle: boolean };
const SIZE_SLACK = 1;

/** Phone: whether every part that does not meet the text box (so is drawn as a normal card) is as wide as the board
 *  and, when the main height is known, that tall: a normal card is the one main size. False when one is not (a part
 *  beside another), and the tide is drawn as plain boxes. Curved parts are not asked. */
function isPlainSizeOk(parts: BoardPart[], size: { width: number; mainH?: number }): boolean {
  const boxIndex = parts.findIndex((part) => part.isTextBox);
  if (boxIndex < 0) return true;
  const meets = getMeetsTextBox(
    parts.map((part) => part.rect),
    boxIndex,
    PLAIN_GAP
  );
  return parts.every((part, index) => {
    if (meets[index] || part.isCircle) return true;
    const isFull = Math.abs(part.rect.w - size.width) <= SIZE_SLACK,
      isMain = size.mainH === undefined || Math.abs(part.rect.h - size.mainH) <= SIZE_SLACK;
    return isFull && isMain;
  });
}

/** The text box part's safe area (its own coordinates) with its left inset made the same as its partner card's, so the
 *  words of both start at the same x. The partner is the card part that overlaps it across the board and sits nearest
 *  above or below it (else the nearest card part). The right edge stays; only a larger inset is taken. */
function getAlignedBoxSafe(parts: SeatedPart[]): Box | null {
  const box = parts.find((part) => part.isTextBox && part.hasCard && part.safe);
  if (!box || !box.safe) return null;
  const getCentre = (rect: Box) => ({ x: rect.x + rect.w / HALF, y: rect.y + rect.h / HALF }),
    from = getCentre(box.rect),
    others = parts.filter((part) => part !== box && part.hasCard && part.safe),
    isOverlapping = (part: SeatedPart) =>
      part.rect.x < box.rect.x + box.rect.w && box.rect.x < part.rect.x + part.rect.w,
    getGap = (part: SeatedPart) => Math.abs(getCentre(part.rect).y - from.y),
    getDistance = (part: SeatedPart) => Math.hypot(getCentre(part.rect).x - from.x, getCentre(part.rect).y - from.y),
    across = others.filter(isOverlapping),
    pool = across.length ? across : others,
    partner = pool.sort((first, second) =>
      across.length ? getGap(first) - getGap(second) : getDistance(first) - getDistance(second)
    )[0];
  if (!partner || !partner.safe) return null;
  const left = Math.max(box.rect.x + box.safe.x, partner.rect.x + partner.safe.x),
    shift = left - (box.rect.x + box.safe.x);
  if (shift <= 0) return null;
  return { ...box.safe, x: box.safe.x + shift, w: box.safe.w - shift };
}

/** Phone: a text box part in the bright tone has no bright partner (user, 2026-11-25: "If a text box shape is white,

 *  its partner cannot also be white"). A part that meets a bright text box part (or another bright part) is not bright
 *  itself: the first bright part in reading order stays, a bright partner of it becomes the dark plain tone.
 *  @param parts each part's rect and tone, in board order @param bright the bright tone @param plain the dark tone
 *  @param gap the gap a partner may be across @returns {string[]} each part's tone after the rule */
function getPartnerTones(
  parts: { rect: Box; tone: string }[],
  tones: { bright: string; plain: string; gap: number }
): string[] {
  const { bright, plain, gap } = tones,
    result = parts.map((part) => part.tone),
    isMeeting = (first: Box, second: Box) => getMeetsTextBox([first, second], 0, gap)[1];
  parts.forEach((part, index) => {
    if (result[index] !== bright) return;
    parts.forEach((other, otherIndex) => {
      if (otherIndex <= index || result[otherIndex] !== bright) return;
      if (isMeeting(part.rect, other.rect)) result[otherIndex] = plain;
    });
  });
  return result;
}

/* phone: a Motif card curves only where it locks into the text box card (user, 2026-11-25): every big corner of a
 * part that faces no partner is a card corner, and a bite beside no partner is dropped; the outline is written
 * again from the board's own corners. */
const PLAIN_RADIUS = 28;
const SLACK = 1;
type Corner = {
  x: number;
  y: number;
  r: number;
  isOuter: boolean;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
};
type Hole = { x: number; y: number; r: number };
type FacingArgs = {
  /** the part's board outline, its rect, its bites and whether the board is mirrored */
  part: { outline: Corner[]; rect: Box; holes: Hole[]; isMirrored: boolean };
  /** the rects a curve may face (the text box; for the text box, its partner cards and circles) */
  partners: Box[];
  gap: number;
  /** keep every bite as it is (the text box part) */
  isKeepingHoles?: boolean;
};

/** How far a point is from a rect along x and y (0 inside). */
const getReach = (point: { x: number; y: number }, box: Box) => ({
  dx: Math.max(box.x - point.x, 0, point.x - (box.x + box.w)),
  dy: Math.max(box.y - point.y, 0, point.y - (box.y + box.h))
});

/** Whether a corner's vertex sits within a gutter of a partner rect (the curves fit into one another). */
const isFacing = (corner: { x: number; y: number }, partners: Box[], gap: number): boolean =>
  partners.some((box) => {
    const { dx, dy } = getReach(corner, box);
    return dx <= gap + SLACK && dy <= gap + SLACK;
  });

/** Whether a bite's circle reaches a partner rect. */
const isBiteFacing = (center: { x: number; y: number }, radius: number, partners: Box[]): boolean =>
  partners.some((box) => {
    const { dx, dy } = getReach(center, box);
    return Math.hypot(dx, dy) <= radius + SLACK;
  });

/** The part's outline with each corner bigger than a card corner that faces no partner made a card corner, and its
 *  bites that touch no partner dropped. `r` is the radius at each rect corner (upper left, upper right, lower right,
 *  lower left; 0 where none). */
function getFacingOutline(args: FacingArgs): { path: string; holes: Hole[]; r: number[] } {
  const { part, partners, gap, isKeepingHoles = false } = args,
    { rect } = part,
    outline = part.outline.map((corner) =>
      corner.r > PLAIN_RADIUS && !isFacing(corner, partners, gap) ? { ...corner, r: PLAIN_RADIUS } : corner
    ),
    holes = isKeepingHoles
      ? part.holes
      : part.holes.filter((hole) => isBiteFacing({ x: rect.x + hole.x, y: rect.y + hole.y }, hole.r, partners)),
    corners = [
      [rect.x, rect.y],
      [rect.x + rect.w, rect.y],
      [rect.x + rect.w, rect.y + rect.h],
      [rect.x, rect.y + rect.h]
    ];
  return {
    path: writeOutline(outline, { left: rect.x, top: rect.y, isMirrored: part.isMirrored }),
    holes,
    r: corners.map(([cornerX, cornerY]) => outline.find((one) => one.x === cornerX && one.y === cornerY)?.r ?? 0)
  };
}

/** A normal phone card's padding (px): top and sides 32, foot 30. */
const CARD_PAD = { top: 32, side: 32, foot: 30 };
/** A card corner (px): a corner radius above it is a curve. */
const CARD_CORNER = 28;
const PAD_HALF = 2;

type PadSafe = { x: number; y: number; w: number; h: number };
type PadMotif = { safe?: PadSafe; words?: PadSafe; holes?: { x: number; y: number; r: number }[] };
type PadSlot = { motif?: PadMotif; r?: number[]; video?: unknown };

/** Whether a big corner or a bite reaches into the top of a part. */
function isCurveAtTop(motif: PadMotif, size: { h: number }, corners: number[]): boolean {
  const [upperLeft = 0, upperRight = 0] = corners;
  return (
    upperLeft > CARD_CORNER ||
    upperRight > CARD_CORNER ||
    (motif.holes || []).some((hole) => hole.y - hole.r < CARD_PAD.top && hole.y < size.h / PAD_HALF)
  );
}

/** @param part the slot's part (its PadMotif shape, corner radii) @param size the part's size (px)
 *  @returns {string} the css padding for a phone part's words, '' when it has no safe area or is a liked video */
function getPhoneMotifPadding(part: PadSlot, size: { w: number; h: number }): string {
  const { motif } = part,
    safe = motif?.safe;
  if (!motif || !safe || motif.words || part.video) return '';
  const top = isCurveAtTop(motif, size, part.r || []) ? safe.y : Math.min(safe.y, CARD_PAD.top),
    right = Math.max(CARD_PAD.side, size.w - safe.x - safe.w),
    foot = Math.max(CARD_PAD.foot, size.h - safe.y - safe.h),
    left = Math.max(CARD_PAD.side, safe.x);
  return `${top}px ${right}px ${foot}px ${left}px`;
}

/** The padding of a PadMotif card's words: on the phone, a normal card's room; else the board's safe area. */
const getSlotPadding = (part: PadSlot, size: { w: number; h: number }, isPhone: boolean): string =>
  (isPhone && getPhoneMotifPadding(part, size)) || getMotifWordsPadding(part.motif, size);

if (typeof module !== 'undefined')
  module.exports = {
    getFacingOutline,
    getCardAtPartBy,
    getTextBoxCard,
    getMotifSeating,
    hasTextBoxCard,
    getMeetsTextBox,
    isPlainSizeOk,
    getAlignedBoxSafe,
    getPartnerTones,
    getSlotPadding,
    getPhoneMotifPadding
  };
