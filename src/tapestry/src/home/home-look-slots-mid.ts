// caps: none
// Tapestry (view): Work Home, Look 2: the middle recipes of the Feed board: Projects (the covers) and Needs you.
// Recipe data: home-look-recipes.ts turns them into rows. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/home/home-look-slots-mid.test.js.
const { LOOK_CORNERS, COVER_CORNERS, LOOK_GUTTER } = require('../art/look-tokens.ts');
const { getSlotRect } = require('./home-look-recipes.ts');
const { getCoverBoxes, getCoverBoxesInOneLine } = require('../art/look-cover-boxes.ts');
const { getSpanW } = require('../art/look-gutter-lines.ts');
const { getTypesWith, LEAVES_NEEDS_ORDER } = require('./card-type-looks.ts');
import type { Group, Recipe, SlotInput } from '../types/look-pack';

// The Feed board's sizes, the design pack's numbers (design-pack/look2/make-look.js).
const COVERS_H = 440;
/** A project's card in the sideways row (the user's sample, 2026-11-24): five fill the row's width, a gutter apart,
 *  at the sample's 303 x 475 shape; more than five scroll sideways at the same size. */
const PROJECT_ACROSS = 5;
const PROJECT_SHAPE = { w: 303, h: 475 };
const getProjectCardW = (total: number): number =>
  Math.floor((total - (PROJECT_ACROSS - 1) * LOOK_GUTTER) / PROJECT_ACROSS);
const getProjectCardH = (total: number): number =>
  Math.round((getProjectCardW(total) * PROJECT_SHAPE.h) / PROJECT_SHAPE.w);
// (the cover's round corners are the sample's third of its width, the small ones a tenth: so they grow with the card
// and stay whole)
const BIG_CORNER = 0.33;
const SMALL_CORNER = 0.1;
const getProjectCorners = ({ w }: { w: number }): number[] =>
  [BIG_CORNER, SMALL_CORNER, BIG_CORNER, SMALL_CORNER].map((share) => Math.round(w * share));
type CoverBoxSize = { w: number; boxW: number; h: number; count: number; lineOf: number; hasProjects: boolean };
const BUBBLE_LAST_COLUMN = 8;
const THIN_FIRST_COLUMN = 9;
const LAST_COLUMN = 12;
const CARD_BOARD_W = 680; // (Capture's width at the board's 1480)
const CIRCLE_W = 220;
const BOARD_REST_W = 1260; // (the board's 1480 less the circle)
const PORTHOLE_EXTRA_W = 180;
const CARD_TO_TASK_X = 140;
const TASK_CORNER = 28;

// ---------- Projects ----------
/** The covers one line of the board holds: the width of a cover (a full line of them at the board's width), and how
 *  many empty covers the row shows with no project at all. */
const BOARD_LINE_COVERS = 5;
const COVER_SYMBOLS = ['halo', 'rosette', 'compass', 'crescent', 'sunburst'];
/** With fewer projects than this, the dotted "Add more projects" card ends the row. */
const FULL_ROW_OF_PROJECTS = 4;
// (with no project at all the row keeps the board's empty covers, the first carrying "Add a project")
const isAddCardShown = (input: SlotInput): boolean => input.shelf > 0 && input.shelf < FULL_ROW_OF_PROJECTS;
// (every project is a cover: the row scrolls sideways, nothing waits behind "See all")
const getCoverCount = (input: SlotInput): number =>
  input.shelf > 0 ? input.shelf + Number(isAddCardShown(input)) : BOARD_LINE_COVERS;
/** With projects, the covers are one sideways line at their full-line width; with none, the board's wrapping line. */
const getCoverPlaces = (size: CoverBoxSize) => (size.hasProjects ? getCoverBoxesInOneLine(size) : getCoverBoxes(size));

const PROJECTS: Recipe = {
  key: 'projects',
  roles: { shelf: { shelf: true } },
  labels: { shelf: 'Projects' },
  bands: [
    {
      groups: [
        {
          id: 'covers',
          variants: [
            {
              needs: ['shelf'],
              natW: 1,
              interlock: {
                name: 'boxes',
                make: getCoverPlaces,
                size: (slot, total, input) => ({
                  w: total,
                  boxW: getProjectCardW(total),
                  h: input.shelf > 0 ? getProjectCardH(total) : COVERS_H,
                  // (a cover is always as narrow as one of a full line of five: never stretched across the row)
                  lineOf: BOARD_LINE_COVERS,
                  count: getCoverCount(input),
                  hasProjects: input.shelf > 0
                })
              },
              parts: [
                {
                  id: 'cover',
                  fill: 'tile',
                  each: {
                    tones: ['pic', 'tonal'],
                    symbols: COVER_SYMBOLS,
                    addLast: isAddCardShown,
                    corners: getProjectCorners
                  },
                  r: COVER_CORNERS
                }
              ]
            }
          ]
        }
      ]
    }
  ],
  padBottom: 40
};

// ---------- Needs you ----------
// widths follow the shared gutter lines (rule 68): the bubble takes columns 1 to 8, Thin notes 9 to 12; the first
// band is 480 tall (the board's 540, a little shorter: user, 2026-11-11)
const FIRST_BAND_H = 480;
// the bubble's own corners: the lower right is square so the clip's tail ends in a point (a rounded box corner would
// shave it off, the owner's review C1)
const BUBBLE_TIP_RADII = '28px 28px 0px 28px';
// the first band, left: the verbal card over the open loops (the bubble, always whole: one without data says so)
const verbalGroup: Group = {
  id: 'n1',
  variants: [
    {
      needsAny: ['verbal', 'ask'],
      natW: (total) => getSpanW(total, 1, BUBBLE_LAST_COLUMN),
      interlock: { name: 'bubble', size: (slot) => ({ w: slot.w, h: FIRST_BAND_H }) },
      parts: [
        {
          id: 'verbal',
          fill: 'verbal',
          from: 0,
          tone: 'teal',
          clip: 'verbal',
          radius: BUBBLE_TIP_RADII,
          symbol: 'halo'
        },
        { id: 'ask', fill: 'ask', from: 1, tone: 's2', keep: ['radius'] }
      ]
    }
  ]
};
const thinGroup: Group = {
  id: 'n2',
  variants: [
    {
      needs: ['thin'],
      natW: (total) => getSpanW(total, THIN_FIRST_COLUMN, LAST_COLUMN),
      parts: [
        {
          id: 'thin',
          fill: 'thin',
          rect: getSlotRect(FIRST_BAND_H),
          tone: 'tonal',
          symbol: 'thin',
          r: LOOK_CORNERS,
          withArt: true
        }
      ]
    }
  ]
};

// the circle (220) keeps its size; the card and the task share the rest (680 and 660 at the board's 1480)
const getCardW = (total: number): number => Math.round((CARD_BOARD_W * (total - CIRCLE_W)) / BOARD_REST_W);
const ALL_THREE = ['capture', 'person', 'guess'];

// all three of Capture, the person circle and the next task: the porthole
const portholeGroup: Group = {
  id: 'porthole',
  variants: [
    {
      needsAny: ALL_THREE,
      natW: 1, // (the only group of its band: it takes the whole width)
      interlock: {
        name: 'porthole',
        size: (slot, total) => ({ w: getCardW(total) + PORTHOLE_EXTRA_W, h: 220, cardW: getCardW(total) })
      },
      parts: [
        { id: 'capture', fill: 'capture', from: 0, tone: 'rust', keep: ['r', 'bite'] },
        { id: 'person', fill: 'person', from: 1, tone: 'stone', keep: ['r'] },
        {
          id: 'task',
          fill: 'guess',
          rect: (slot, total) => ({
            x: slot.x + getCardW(total) + CARD_TO_TASK_X,
            y: 0,
            w: total - (getCardW(total) + CARD_TO_TASK_X),
            h: 220
          }),
          tone: 'teal',
          r: [0, TASK_CORNER, TASK_CORNER, 0],
          bite: { x: -70, y: 110, r: 130 }
        }
      ]
    }
  ]
};

const NEEDS: Recipe = {
  key: 'needs',
  roles: {
    // (the speech bubble: a Verbal card (Work) wins it; without one it holds the resurfaced open loop, "Still open?",
    // so the Personal feed, which makes no Verbal card, fills it. A card is taken once, so it is never drawn twice)
    verbal: { card: 'verbal', alt: 'resurfaced' },
    ask: { card: 'loop' },
    thin: { card: 'thin' },
    // (the Personal feed makes a Todos card and no filed-event card; the Work feed the other way round: no fork here)
    capture: { card: 'todos', alt: 'meeting' },
    person: { card: 'person' },
    // (Best guess sits in the porthole's third seat, the one Next task had; Next task is in Headlines now)
    guess: { card: 'guess' }
  },
  bands: [
    { groups: [verbalGroup, thinGroup] },
    {
      groups: [portholeGroup]
    }
  ],
  labels: {
    verbal: 'Still open?',
    ask: 'Open loops',
    thin: 'Thin notes',
    capture: 'Capture',
    person: 'Person',
    guess: 'Best guess'
  },
  padBottom: 40,
  holdsLeftovers: true,
  overflow: ['guess']
};

// the cards the other rows take when they have no slot (so Needs you does not keep a row open for them)
const NOT_NEEDS = getTypesWith('leavesNeeds', LEAVES_NEEDS_ORDER);

if (typeof module !== 'undefined') module.exports = { COVER_SYMBOLS, NEEDS, NOT_NEEDS, PROJECTS };
