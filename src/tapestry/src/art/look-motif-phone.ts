// caps: none
// Tapestry (art): the phone's two changes to a laid-out Motif (the user, 2026-11-09): a board whose big curves face
// left is mirrored, so they face right and the words keep the left edge; and a text box's lower right corner is a
// normal 28 px card corner (a big curve there cut the words). Desktop boards never come through here.
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/art/look-motif-phone.test.js.

const CARD_CORNER = 28;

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
type Bite = { x: number; y: number; r: number };
type RawPart = {
  name: string;
  rect: { x: number; y: number; w: number; h: number };
  shape: { kind: string; outline?: Corner[] };
  bites?: Bite[];
  [key: string]: unknown;
};

/** A text box's lower right corner as a card corner: the outline corner at the rect's lower right gets 28. */
function makeTextBoxesSquare(parts: RawPart[]): RawPart[] {
  return parts.map((part) => {
    const outline = part.shape.outline;
    if (part.name !== 'text box' || !outline) return part;
    const right = part.rect.x + part.rect.w,
      foot = part.rect.y + part.rect.h;
    return {
      ...part,
      shape: {
        ...part.shape,
        outline: outline.map((corner) =>
          corner.x === right && corner.y === foot && corner.isOuter && corner.r > CARD_CORNER
            ? { ...corner, r: CARD_CORNER }
            : corner
        )
      }
    };
  });
}

/** How far a part's corners reach beyond a card corner on each side: [left, right]. */
function getBigCorners(part: RawPart): [number, number] {
  const sums: [number, number] = [0, 0];
  for (const corner of part.shape.outline || []) {
    if (!corner.isOuter || corner.r <= CARD_CORNER) continue;
    const isLeft = corner.x === part.rect.x,
      isRight = corner.x === part.rect.x + part.rect.w;
    if (isLeft !== isRight) sums[isLeft ? 0 : 1] += corner.r - CARD_CORNER;
  }
  return sums;
}

/** Whether a board's big curves face left more than right (a circle has none). */
function isLeftFacing(parts: RawPart[]): boolean {
  let left = 0,
    right = 0;
  for (const part of parts) {
    const [leftSum, rightSum] = getBigCorners(part);
    left += leftSum;
    right += rightSum;
  }
  return left > right;
}

/** The board flipped left to right (its outline's turns and bites with it), `width` wide. */
function mirrorParts(parts: RawPart[], width: number): RawPart[] {
  return parts.map((part) => ({
    ...part,
    rect: { ...part.rect, x: width - part.rect.x - part.rect.w },
    shape: part.shape.outline
      ? {
          ...part.shape,
          outline: part.shape.outline.map((corner) => ({
            ...corner,
            x: width - corner.x,
            inX: -corner.inX,
            outX: -corner.outX
          }))
        }
      : part.shape,
    bites: part.bites?.map((bite) => ({ ...bite, x: width - bite.x }))
  }));
}

/** A safe area flipped the same way. */
const mirrorRect = (rect: { x: number; y: number; w: number; h: number }, width: number) => ({
  ...rect,
  x: width - rect.x - rect.w
});

/** A laid-out board's parts as the phone draws them: each text box's foot square, and the whole board mirrored when its
 *  big curves face left (a mirrored text box is made square again). */
function getPhoneParts(parts: RawPart[], width: number): { parts: RawPart[]; isMirrored: boolean } {
  const shaped = makeTextBoxesSquare(parts),
    isMirrored = isLeftFacing(shaped);
  return { parts: isMirrored ? makeTextBoxesSquare(mirrorParts(shaped, width)) : shaped, isMirrored };
}

if (typeof module !== 'undefined') module.exports = { getPhoneParts, mirrorRect };
