// caps: none
// Tapestry (art): the places of the project covers (and the dotted "Add more projects" card): every box is as wide as
// one in a full line, however few there are, so a cover is never stretched across the row. A full line holds the most
// boxes (up to `lineOf`) that stay at least MIN_BOX_W wide; fewer boxes sit left to right, one gutter apart; too many
// for a line start the next one. Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/art/look-cover-boxes.test.js.
const { LOOK_GUTTER } = require('./look-tokens.ts');

const MIN_BOX_W = 200;

type CoverBoxSize = { w: number; h: number; count: number; lineOf: number };

const getBoxWidth = (width: number, perLine: number): number =>
  Math.floor((width - (perLine - 1) * LOOK_GUTTER) / perLine);

/** How many boxes a full line holds at this row width: `lineOf`, or fewer while they would be under MIN_BOX_W. When
 *  they do not fit one line, the lines are even (five at four a line are three and two), so no box sits alone. */
function getBoxesPerLine(width: number, lineOf: number, count: number): number {
  let perLine = lineOf;
  while (perLine > 1 && getBoxWidth(width, perLine) < MIN_BOX_W) perLine--;
  return count > perLine ? Math.ceil(count / Math.ceil(count / perLine)) : perLine;
}

/** @returns the rect of each box, from the row's top left */
function getCoverBoxes({ w, h, count, lineOf }: CoverBoxSize) {
  const perLine = getBoxesPerLine(w, lineOf, count),
    boxW = getBoxWidth(w, perLine);
  return Array.from({ length: count }, (_, index) => {
    const place = index % perLine,
      left = place * (boxW + LOOK_GUTTER),
      top = Math.floor(index / perLine) * (h + LOOK_GUTTER);
    // (the last box of a full line takes the pixel left over)
    return { id: 'box' + index, rect: { x: left, y: top, w: place === perLine - 1 ? w - left : boxW, h } };
  });
}

type OneLineSize = { boxW: number; h: number; count: number };

/** The boxes of a sideways row: all on one line, each `boxW` wide and `h` tall, one gutter apart, whatever the
 *  window's width: the row scrolls instead of making the boxes smaller or wrapping them. */
function getCoverBoxesInOneLine({ boxW, h, count }: OneLineSize) {
  return Array.from({ length: count }, (_, index) => ({
    id: 'box' + index,
    rect: { x: index * (boxW + LOOK_GUTTER), y: 0, w: boxW, h }
  }));
}

if (typeof module !== 'undefined') module.exports = { getCoverBoxes, getCoverBoxesInOneLine };
