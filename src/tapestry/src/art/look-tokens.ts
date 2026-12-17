// caps: none
// The gutter, corner radii, title sizes and text paddings are the design pack's numbers
// (design-pack/look2/make-look.js); each is a named constant below, so the tables read as names.
// Tapestry (art): Look 2 tokens: the one place for the numbers every Look row and card is built from: the gutter, the
// corner sets, the type scale (title size per card role) and the text padding per card role. Pure: no Obsidian, no
// DOM. Tested in Node: tapestry/test/art/look-tokens.test.js.
// A role is what a card is for in a row (a lead card, a quote, a recap), not where it sits. Tokens are named by that
// function, so a new layout takes a role and gets its type and padding.

const { getQuotePlace } = require('./look-quote-place.ts');

type Corners = number[];
/** One side of a padding: a number of px, or the part of the card's width (or height) that is left once `less` px
 *  of picture or neighbour is taken off (never below `min`), so the words stay in the solid part of an interlocked
 *  shape. */
type PadSide = number | { from: 'w' | 'h'; less: number; min: number };
type Padding = [PadSide, PadSide, PadSide, PadSide];

const LOOK_GUTTER = 20;
// (a px value used in the tables below, named by its value)
const PX_20 = 20;
const PX_22 = 22;
const PX_24 = 24;
const PX_26 = 26;
const PX_27 = 27;
const PX_28 = 28;
const PX_30 = 30;
const PX_32 = 32;
const PX_34 = 34;
const PX_36 = 36;
const PX_40 = 40;
const PX_56 = 56;
const PX_64 = 64;
const PX_68 = 68;
const PX_70 = 70;
const PX_72 = 72;
const PX_80 = 80;
const PX_88 = 88;
const PX_90 = 90;
const PX_96 = 96;
const PX_120 = 120;
const PX_149 = 149;
const PX_200 = 200;
const PX_230 = 230;
const PX_330 = 330;
const PX_372 = 372;
const PX_736 = 736;
const LOOK_CORNERS: Corners = [PX_28, PX_28, PX_28, PX_28];
const COVER_CORNERS: Corners = [PX_88, PX_28, PX_88, PX_28];

// Title size (px) per role.
const TITLE_NEXT = 24;
const TITLE_CONTRA = 24;
// (user, 2026-11-12: "the Now Font is way too large, I cant read anything of it": two lines at 26 px)
const TITLE_NOW = 24;
const TITLE_SINCE = 24;
const TITLE_RECENT = 24;
const TITLE_GUESS = 24;
const TITLE_VERBAL = 24;
const TITLE_ASK = 24;
const TITLE_THIN = 24;
const TITLE_CAPTURE = 24;
const TITLE_PERSON = 24;
const TITLE_TASK = 24;
const TITLE_LEAF = 24; // (user, 2026-11-23: the 24 px card title, so the Learning card's list has room in its 309 px)
const TITLE_QUOTE = 44;
const TITLE_RECAP = 24;
/** Title size (px) per role. Type size never changes with the text: a long title is clamped, not shrunk. */
const LOOK_TYPE_SCALE: Record<string, number> = {
  next: TITLE_NEXT,
  contra: TITLE_CONTRA,
  now: TITLE_NOW,
  since: TITLE_SINCE,
  recent: TITLE_RECENT,
  guess: TITLE_GUESS,
  verbal: TITLE_VERBAL,
  ask: TITLE_ASK,
  thin: TITLE_THIN,
  capture: TITLE_CAPTURE,
  person: TITLE_PERSON,
  task: TITLE_TASK,
  leaf: TITLE_LEAF,
  quote: TITLE_QUOTE,
  recap: TITLE_RECAP
};
const LOOK_TYPE_DEFAULT = 24;

/** Text padding per role (top, right, bottom, left). 0 is none. */
const LOOK_PADDING: Record<string, Padding> = {
  next: [PX_30, { from: 'w', less: PX_372, min: PX_32 }, { from: 'h', less: PX_200, min: PX_24 }, PX_32],
  guess: [PX_68, PX_32, PX_24, PX_32],
  contra: [PX_30, PX_32, PX_30, PX_32],
  now: [PX_27, PX_32, PX_70, PX_32], // (3 less top than the 30 of its row: two 24 px title lines fit; 28 cuts to one)
  // (since: 2 px less at the foot: a two-line title and the Got it line fit the 190 px card)
  since: [PX_26, PX_32, PX_20, PX_32],
  recent: [PX_26, PX_32, PX_22, PX_32],
  verbal: [PX_30, { from: 'w', less: PX_736, min: PX_36 }, { from: 'h', less: PX_230, min: PX_24 }, PX_32],
  ask: [PX_30, PX_36, PX_30, PX_32],
  thin: [0, PX_90, 0, PX_90],
  // (the desktop thin card reads from the top left like every card: the same top and sides as the plain card, and the
  // foot keeps clear of its button line; the phone keeps the centred 90 px sides above)
  thinLeft: [PX_30, PX_32, PX_80, PX_32],
  capture: [PX_28, PX_120, PX_30, PX_32],
  person: [PX_30, PX_20, PX_28, PX_20], // (chip, name, pill and links fill the 220 px circle)
  task: [PX_28, PX_40, PX_30, PX_96],
  leaf: [PX_72, PX_56, PX_40, PX_32],
  // (word: 149 is the circle's bite, 129 in at the word, plus 20)
  word: [PX_36, { from: 'w', less: PX_330, min: PX_149 }, PX_30, PX_32],
  panel: [PX_36, PX_32, PX_40, PX_32],
  quote: [PX_64, PX_56, PX_56, PX_32],
  recap: [PX_64, PX_56, PX_34, PX_32],
  // (shot: Look back's screenshot card, the recap's leaf mirrored: words on the recap's line, law 15)
  shot: [PX_64, PX_64, PX_34, PX_32]
};
const LOOK_PADDING_DEFAULT: Padding = [PX_30, PX_34, PX_28, PX_32];

/** The page's side gutter is the board's 60 of 1600 (a share of the width, so the hero scales), up to the cap. */
const BOARD_PAGE_GUTTER = 60;
const BOARD_PAGE_WIDTH = 1600;
const LOOK_PAGE_GUTTER_SHARE = BOARD_PAGE_GUTTER / BOARD_PAGE_WIDTH;
const LOOK_PAGE_CAP = 1708;
const getPageGutter = (width: number): number => Math.round(Math.min(width, LOOK_PAGE_CAP) * LOOK_PAGE_GUTTER_SHARE);
/** What is left of a page width between its two gutters. */
const GUTTERS_PER_PAGE = 2;
const getPageInner = (width: number): number => width - GUTTERS_PER_PAGE * getPageGutter(width);

/** The hero clock's digits (px). The board sets Cinzel at 56; Inter (kept: a 1 never reads as I) fills more. */
const LOOK_HERO_CLOCK_SIZE = 64;

/** Rule 7 (user, 2026-11-10; 26 px became 24 px on 2026-11-12, user's pick): a note title in any card narrower than
 *  LOOK_NARROW_CARD px is set at 24 px so two lines fit; at 300 px and wider it keeps the role's size. A quote (its own
 *  rule below) and the fixed word cards are not note titles and are left out. */
const LOOK_NARROW_CARD = 300; // (a card narrower than this, px: rule 7's 24 px title)
const LOOK_NARROW_TITLE_SIZE = 24;
const LOOK_NARROW_EXEMPT = ['quote', 'word'];

/** Rule 7's exception for a quote (user, 2026-11-10, finding 18): in a card under QUOTE_NARROW_BELOW px wide, a quote
 *  that would run one or two words a line drops ONE size, once, to the size the Verbal card's quote already uses.
 *  Never smaller, never cut. "One or two words a line" is judged from the card's text width and the quote's average
 *  word: under QUOTE_MAX_WORDS_PER_LINE words a line (an average glyph is QUOTE_GLYPH_WIDTH of the size). */
const QUOTE_NARROW_BELOW = 340;
const QUOTE_STEP_DOWN_SIZE = 24;
const QUOTE_MAX_WORDS_PER_LINE = 2.5;
const QUOTE_GLYPH_WIDTH = 0.55;
const QUOTE_MIN_WORDS = 3; // (one or two words cannot run fewer a line)

/** About how many of the quote's words fit a line at the board's size in a card `width` px wide. */
const getQuoteWordsPerLine = (width: number, text: string): number => {
  const words = text.split(/\s+/).filter(Boolean),
    [, right, , left] = LOOK_PADDING.quote as number[], // (the quote's padding is four plain numbers)
    letters = words.reduce((sum, word) => sum + word.length, 0);
  if (!words.length) return Infinity;
  const charsPerLine = Math.max(1, (width - left - right) / (LOOK_TYPE_SCALE.quote * QUOTE_GLYPH_WIDTH));
  return charsPerLine / (letters / words.length + 1);
};

/** The quote's type size in a card `width` px wide: the board's, or one step down (see above). */
const getQuoteSize = (width: number, text = ''): number => {
  const isNarrow = width < QUOTE_NARROW_BELOW,
    isRunning = text.split(/\s+/).filter(Boolean).length >= QUOTE_MIN_WORDS,
    isThin = getQuoteWordsPerLine(width, text) < QUOTE_MAX_WORDS_PER_LINE;
  return isNarrow && isRunning && isThin ? QUOTE_STEP_DOWN_SIZE : LOOK_TYPE_SCALE.quote;
};

const getTitleSize = (role: string, width = Infinity, text = ''): number => {
  if (role === 'quote') return getQuoteSize(width, text);
  const isSqueezed = width < LOOK_NARROW_CARD && !LOOK_NARROW_EXEMPT.includes(role);
  return isSqueezed ? LOOK_NARROW_TITLE_SIZE : (LOOK_TYPE_SCALE[role] ?? LOOK_TYPE_DEFAULT);
};

/** Rule 17 (user, 2026-11-10): every card's title takes up to two lines, then an ellipsis, whatever the role or the
 *  card's width. The size never changes with the text; the line count is the same for a short title and a long one. */
const LOOK_TITLE_LINES = 2;
/** Named exception (user, 2026-11-12: Now needs "room to show me what it's saying", not three words): the Now card's
 *  title takes up to three lines in its taller card. */
const LOOK_TITLE_LINES_OF: Record<string, number> = { now: 3 };
const getTitleLines = (role = ''): number => LOOK_TITLE_LINES_OF[role] ?? LOOK_TITLE_LINES;

/** How many lines a role's body text may take (0: no set count; the overflow guard cuts it to fit). Contradictions sits
 *  on a shade at the foot of its art; two lines of title and two of body keep every word inside the shade. */
const LOOK_TEXT_LINES: Record<string, number> = { contra: 2 };
const getTextLines = (role: string): number => LOOK_TEXT_LINES[role] ?? 0;

/** The title lines a card keeps while it has any other block to cut (the body goes first): all of them (rule 17). */
const getTitleFloor = (): number => LOOK_TITLE_LINES;

/** The widest a line of text runs inside a card (px): a card wider than this keeps its words in the measure and
 *  leaves the rest to its line art. No board slot is wider, so the board's paddings do not move. */
const LOOK_MEASURE = 800;
/** The cards whose words sit in the middle of the card (the rest of the width is shared by both sides). */
// (Best guess reads from the left like its row: user, 2026-11-24, one alignment per row)
const LOOK_CENTRED = ['thin', 'person'];
/** A centred card shares its extra width between its two sides. */
const SIDES_SHARING = 2;

/** Which dynamic sides take their minimum: all of them (a card in the narrow column), only the ones measured from the
 *  height (a card stretched to fill its band: nothing is interlocked below it), or none. */
type Plain = boolean | 'height';

const getSide = (side: PadSide, size: { w: number; h: number }, isPlain: Plain): number => {
  if (typeof side === 'number') return side;
  const isMin = isPlain === true || (isPlain === 'height' && side.from === 'h');
  return isMin ? side.min : Math.max(side.min, size[side.from] - side.less);
};

/** The css padding of a role's text in a card of `size`: "top right bottom left", each in whole px. `isPlain` is a
 *  card in the narrow column: no interlocked picture beside it, so the sides that keep words off one take their
 *  minimum. */
function getPaddingOf(role: string, size: { w: number; h: number }, isPlain: Plain): string {
  const { w } = size,
    sides = LOOK_PADDING[role] ?? LOOK_PADDING_DEFAULT;
  const [top, right, bottom, left] = sides.map((side) => Math.round(getSide(side, size, isPlain)));
  // a card wider than the measure keeps its words in it: the rest goes to the right, or to both sides of a centred card
  const extra = Math.max(0, w - left - right - LOOK_MEASURE),
    share = LOOK_CENTRED.includes(role) ? Math.round(extra / SIDES_SHARING) : 0;
  return [top, right + extra - share, bottom, left + share].map((side) => `${side}px`).join(' ');
}

/** The padding role of a slot: the desktop's thin card has its own (words from the top left), the rest are their id. */
const getPaddingRole = (slotId: string, isPhone: boolean): string =>
  slotId === 'thin' && !isPhone ? 'thinLeft' : slotId;

const getTextPadding = (role: string, width: number, height: number): string =>
  getPaddingOf(role, { w: width, h: height }, false);
/** The same for a card in the narrow column (nothing beside it). */
const getColumnPadding = (role: string, width: number, height: number): string =>
  getPaddingOf(role, { w: width, h: height }, true);

const CORNER_GAP = 8;
/** A role's css padding with its left side moved in so the first line clears a top-left curve of `radius`. A card
 *  whose role centres its words (LOOK_CENTRED: the person circle, rule 14) moves both sides in the same, so the block
 *  stays on its middle. */
function getCornerPadding(padding: string, radius: number, role = ''): string {
  const [top, right, bottom, left] = padding.split(' ').map((side) => parseFloat(side)),
    isCentred = LOOK_CENTRED.includes(role);
  if (top >= radius) return padding;
  const rise = radius - top,
    clear = Math.ceil(radius - Math.sqrt(radius * radius - rise * rise)) + CORNER_GAP,
    side = Math.max(left, clear);
  return [top, isCentred ? Math.max(right, side) : right, bottom, isCentred ? Math.max(right, side) : side]
    .map((value) => `${value}px`)
    .join(' ');
}

/** The left padding of the quote caption on a picture whose bottom-left corner has `radius`: the card's 32 px margin,
 *  moved in only where even the lifted caption meets the curve (art/look-quote-place.ts holds the sum and its foot). */
const getQuoteLeft = (radius: number): number => getQuotePlace(radius).left;

if (typeof module !== 'undefined')
  module.exports = {
    COVER_CORNERS,
    LOOK_CORNERS,
    LOOK_GUTTER,
    LOOK_HERO_CLOCK_SIZE,
    LOOK_MEASURE,
    LOOK_NARROW_CARD,
    LOOK_NARROW_TITLE_SIZE,
    LOOK_PADDING,
    getColumnPadding,
    getPaddingRole,
    getQuoteLeft,
    getCornerPadding,
    getTextLines,
    getTitleFloor,
    getTitleLines,
    getPageGutter,
    getPageInner,
    LOOK_TYPE_SCALE,
    QUOTE_STEP_DOWN_SIZE,
    getQuoteSize,
    getQuoteWordsPerLine,
    getTextPadding,
    getTitleSize
  };
