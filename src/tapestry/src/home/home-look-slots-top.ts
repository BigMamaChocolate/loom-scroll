// caps: none
// (the Feed board's slot sizes and x / y / w / h are the design pack's numbers: design-pack/look2/make-look.js)
// Tapestry (view): Home, Look 2: the Headlines recipe: Next event, Best guess, Contradictions and Now in the
// first band, Since you looked and Recent in the second. Recipe data: home-look-recipes.ts turns it into the row. Each
// group is an interlock used whole: a partner with no data shows its header and "Nothing here today"; a group with no
// data in it at all drops (the horn and the foot pair a picture with their card, so they stay while the row has data).
// Widths follow the shared gutter lines (rule 68, look-gutter-lines.ts): columns 3 | 3 | 6 of 12, Since and Recent
// split on the half line, Now's gap on the line after column 9. Pure: no Obsidian, no DOM. Tested in Node:
// tapestry/test/home/home-look-slots-top.test.js.
const { getGutterLine, getSpanW } = require('../art/look-gutter-lines.ts');
const { LOOK_GUTTER, LOOK_CORNERS } = require('../art/look-tokens.ts');
const { WIDE_RATIO } = require('./home-card-language.ts');
import type { Group, Recipe, SlotInput } from '../types/look-pack';

/** The width the board is drawn at; its sizes are what the checks compare every width with. */
const BOARD_W = 1480;
/** The first band's height: the board's 640 again (user, 2026-11-12: the top cards were too squat at 560). */
const BAND_H = 640;
/** The circle under Best guess: its column, never larger than at the board's width (rule 56). */
const HALF = 2;
/** The grid columns (of 12) the three cluster widths are counted in: the horn's first three, Best guess's 4 to 6 and
 *  Contradictions's last six; Now's gap is on the line after column 9. */
const HORN_COLUMNS = { from: 1, to: 3 };
const GUESS_COLUMNS = { from: 4, to: 6 };
const CONTRA_COLUMNS = { from: 7, to: 12 };
const NOW_GAP_COLUMN = 9;
const getHornW = (total: number): number => getSpanW(total, HORN_COLUMNS.from, HORN_COLUMNS.to);
const getGuessW = (total: number): number => getSpanW(total, GUESS_COLUMNS.from, GUESS_COLUMNS.to);
/** The horn's box (Next event with its tail) against its flat part, the board's own proportion (343 / 230). */
const HORN_BOX = 343;
const HORN_FLAT = 230;
/** The corners of Since you looked and Recent: small ones, and the big curve each draws on its outer lower or upper
 *  side. */
const SMALL_CORNER = 28;
const BIG_CORNER = 95;
const getCircleW = (total: number): number => Math.min(getGuessW(total), getGuessW(BOARD_W));
/** Best guess is at most 15% taller than at the board (rule 58). In a narrower window its circle is smaller, so the
 *  band is rebuilt shorter instead (it keeps the full BAND_H from about 1000 px up). */
const GUESS_GROWTH = 1.15;
const MAX_GUESS_H = Math.floor((BAND_H - getGuessW(BOARD_W) / HALF) * GUESS_GROWTH);
const getBaseBandH = (total: number): number => Math.min(BAND_H, MAX_GUESS_H + Math.floor(getCircleW(total) / HALF));
/** The top cards took a little over half of the band (user, 2026-11-12: "everything above this line needs to be
 *  longer"; 55% is the least that gives Now's title its three lines): Now ends a gutter above that line, and Next
 *  event's flat foot ends level with it (its box is 343 / 230 of its flat part, the horn's own proportion). On the
 *  board they took 290 / 640. */
const TOP_SHARE = 0.55;
const getBaseTopH = (total: number): number => Math.round(getBaseBandH(total) * TOP_SHARE);
/** The top band is one and a half times as tall as that (user, 2026-11-14: it was doubled, then "Too big, reduce
 *  that by 50%": half of the added height goes); the bottom band is cut separately (BOTTOM_SHRINK). A named
 *  exception to rule 58 (Best guess and Next event grow past 15%). */
const TOP_GROWTH = 1.5;
const getNotchY = (total: number): number => Math.round(getBaseTopH(total) * TOP_GROWTH);
/** The bottom band (the quote picture, the circle, the Pipeline card) is a quarter shorter (user, 2026-11-14: "reduce
 *  this by 25%": 288 -> 216 at 1240). The circle stays a circle and keeps its column width, so it stands taller than
 *  its share of the band and bites further up into Best guess (which ends at the circle's middle, so it is shorter). */
const BOTTOM_SHRINK = 0.75;
/** The quote picture (the horn's lower card) must stay below the wide ratio (home-card-language.ts: a wide part holds
 *  no picture), so from a feed of about 1450 px up the band is a few px taller than 75% (222 instead of 216 at 1480),
 *  and never taller than it was. */
const getWideLimitH = (total: number): number => Math.floor(getHornW(total) / WIDE_RATIO) + 1;
const getBottomH = (total: number): number => {
  const old = getBaseBandH(total) - getBaseTopH(total);
  return Math.min(old, Math.max(Math.round(old * BOTTOM_SHRINK), getWideLimitH(total)));
};
const getBandH = (total: number): number => getNotchY(total) + getBottomH(total);
/** The line the quote picture, the circle and Now's foot are measured from: the top of the circle (user, 2026-11-24:
 *  the quote picture rises to the circle's top, and Now ends a gutter above that line). */
const getCircleTopY = (total: number): number => getBandH(total) - getCircleW(total);
/** The quote picture is taller than its old top (the line under the top cards) by this much; its words are held where
 *  they stood (the card pads its top by it). */
const getQuoteRise = (total: number): number => getNotchY(total) - getCircleTopY(total);
/** Next event's flat foot ends a gutter above the circle's top (and so above the quote picture); its box reaches
 *  below the foot by the same depth as before the top band grew, so the tail's bite and the picture nested in it keep
 *  their shape. */
const getNextFlatH = (total: number): number => getCircleTopY(total) - LOOK_GUTTER;
const getBaseNextH = (total: number): number => Math.round(((getBaseTopH(total) - LOOK_GUTTER) * HORN_BOX) / HORN_FLAT);
const getNextH = (total: number): number =>
  getNextFlatH(total) + getBaseNextH(total) - (getBaseTopH(total) - LOOK_GUTTER);

// cluster 1: Next event + the picture with its quote (horn), the first three columns
const nextCluster: Group = {
  id: 'c1',
  variants: [
    {
      natW: getHornW,
      isFixed: true,
      interlock: {
        name: 'horn',
        size: (slot, total) => ({ w: slot.w, h: getBandH(total), upperH: getNextH(total), flatH: getNextFlatH(total) })
      },
      parts: [
        { id: 'next', fill: 'meeting', from: 0, tone: 'rust', clip: 'next', keep: ['flatH'] },
        {
          id: 'sync',
          fill: 'picture',
          from: 1,
          // (a vault with no picture to spare leaves this seat a tile: with no motif it is a blank tile, the board
          // layout fails its P7 check and the row falls back to plain boxes that drop Next event, Now and the rest)
          tileSymbol: 'halo',
          keep: ['r'],
          with: (_slot, total) => ({ quoteRise: getQuoteRise(total) })
        }
      ]
    }
  ]
};

// cluster 2: Best guess and the circle under it (foot), the next three columns; the circle fills its column (a named
// exception to rule 56: it grows and shrinks with the window), so it stands a gutter from both neighbours. Past the
// board's width the circle stops growing and Contradictions takes the room, so that gutter drifts off its line
const guessCluster: Group = {
  id: 'c2',
  variants: [
    {
      natW: getCircleW,
      isFixed: true,
      interlock: {
        name: 'foot',
        size: (slot, total) => ({
          w: slot.w,
          h: getBandH(total),
          maxCircle: getCircleW(total),
          isColumnFilled: true,
          bottomCorner: LOOK_CORNERS[2] // (an arch: round top, boxy foot with the standard card corner)
        })
      },
      parts: [
        { id: 'guess', fill: 'guess', from: 0, tone: 'sand', clip: 'guess', keep: ['archRadius'] },
        // (no words on the circle: over a soft picture it was a blank disc, so it always draws the orbit rings, the
        // Best guess line art, fitted to the circle: home-look-svg.ts getOrbitSvg)
        { id: 'circle', fill: 'picture', from: 1, keep: ['r'], tileSymbol: 'crescent', symbol: 'orbit' }
      ]
    }
  ]
};

// cluster 3: Contradictions with Now inside its corner (turn), the last six columns; the notch is cut so Now's left
// gutter starts on the line after column 9
const contraCluster: Group = {
  id: 'c3',
  variants: [
    {
      needsAny: ['contra', 'now'],
      natW: (total) => getSpanW(total, CONTRA_COLUMNS.from, CONTRA_COLUMNS.to),
      interlock: {
        name: 'turn',
        size: (slot, total) => ({
          w: slot.w,
          h: getBandH(total),
          notchX: getGutterLine(total, NOW_GAP_COLUMN) - slot.x,
          notchY: getCircleTopY(total) // (Now ends a gutter above the quote picture's new top)
        })
      },
      parts: [
        {
          id: 'contra',
          fill: 'contra',
          from: 0,
          tone: 'contra',
          clip: 'l',
          keep: ['notchX', 'notchY'],
          symbol: 'twin',
          withArt: true
        },
        { id: 'now', fill: 'now', from: 1, tone: 'stone', keep: ['r'] }
      ]
    }
  ]
};

// the second band: Since you looked and Recent split on the half line, under the first band's gutter between Best guess
// and Contradictions, so a single gutter runs top to bottom
const getSinceW = (total: number): number => getHornW(total) + LOOK_GUTTER + getCircleW(total);
const sinceGroup: Group = {
  id: 'since',
  variants: [
    {
      needsAny: ['since', 'recent'],
      natW: 1, // (the only group of its band: it takes the whole width)
      parts: [
        {
          id: 'since',
          fill: 'since',
          rect: (slot, total) => ({ x: slot.x, y: 0, w: getSinceW(total), h: 190 }),
          tone: 'outline',
          r: [SMALL_CORNER, SMALL_CORNER, SMALL_CORNER, BIG_CORNER]
        },
        {
          id: 'recent',
          fill: 'recent',
          rect: (slot, total) => ({
            x: slot.x + getSinceW(total) + LOOK_GUTTER,
            y: 0,
            w: slot.w - getSinceW(total) - LOOK_GUTTER,
            h: 190
          }),
          tone: 'outline',
          r: [SMALL_CORNER, BIG_CORNER, SMALL_CORNER, SMALL_CORNER]
        }
      ]
    }
  ]
};

const HEADLINES: Recipe = {
  key: 'headlines',
  roles: {
    // (the tall card in the second column holds the Next task card, type 'handme'; Best guess is in Needs you)
    guess: { card: 'handme' },
    // (no two notes disagree: the slot shows "One note or two?" when two notes look like one)
    contra: { card: 'contra', alt: 'twonotes' },
    meeting: { zone: 'meeting' },
    now: { zone: 'now' },
    since: { zone: 'since' },
    recent: { zone: 'recent' }
  },
  labels: {
    guess: 'Next task',
    contra: 'Contradictions',
    meeting: 'Next event',
    now: 'Now',
    since: 'Since you looked',
    recent: 'Recent'
  },
  bands: [{ groups: [nextCluster, guessCluster, contraCluster] }, { groups: [sinceGroup] }],
  padBottom: 40,
  overflow: ['handme', 'contra']
};

if (typeof module !== 'undefined') module.exports = { HEADLINES };
