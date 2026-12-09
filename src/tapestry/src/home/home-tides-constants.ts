// caps: none
// Tapestry (view): Home: the sizes of the tides under today's end card (home-tides-rows.ts, home-tides.ts). Plain boxes
// with the 28 px corner of the plain boxes; heights in board pixels. Pure data.
const TIDE_SIZE = {
  cards: 3, // a tide is three resurfaced notes (decision 4): one across, then two side by side
  corner: 28,
  airyH: 240, // the one-across row
  heavyH: 360, // the two side by side
  columnH: 260, // one card to a line (narrow, phone): a picture's height, a text card's minimum
  endW: 560, // today's end bar, when today's end part is not at hand
  endH: 84, // (the 44 px button and the 20 px a card keeps between its words and its edge, above and below)
  padBottom: 20 // one gutter under each tide row (home-tides.css takes away the header space and the row margin)
};

// The shapes the matcher (home-look-match.ts) picks from for a heavy row: two plain boxes, their widths in these
// proportions (packed with one gutter, never stretched past the row). No board recipe: the seeded order picks.
const WIDE = 3,
  NARROW = 2; // (3:2, a wide box beside a narrow one)
const TIDE_SPLITS = [
  { id: 'even', natW: [1, 1] },
  { id: 'wide-left', natW: [WIDE, NARROW] },
  { id: 'wide-right', natW: [NARROW, WIDE] }
];

if (typeof module !== 'undefined') module.exports = { TIDE_SIZE, TIDE_SPLITS };
