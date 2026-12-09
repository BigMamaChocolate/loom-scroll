// caps: none
// Tapestry (view): Work Home, Look 2: the last recipes of the Feed board: Learn, Inspiration, Look back and the end
// bar. Recipe data: home-look-recipes.ts turns them into rows. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/home/home-look-slots-low.test.js.
const { LOOK_CORNERS, LOOK_GUTTER } = require('../art/look-tokens.ts');
const { getSlotRect } = require('./home-look-recipes.ts');
const { getGutterLine, getSpanW } = require('../art/look-gutter-lines.ts');
import type { Group, Recipe } from '../types/look-pack';
const HALF = 2;
const PX_4 = 4;
const PX_5 = 5;
const PX_8 = 8;
const PX_9 = 9;
const PX_12 = 12;
const PX_28 = 28;
const PX_36 = 36;
const PX_50 = 50;
const PX_60 = 60;
const PX_72 = 72;
const PX_100 = 100;
const PX_130 = 130;
const PX_140 = 140;
const PX_180 = 180;
const PX_200 = 200;
const PX_240 = 240;
const PX_400 = 400;
const PX_440 = 440;
/** Corners of a circle: half of the widest (480), so a circle is round at any width (a smaller one is clamped). */
const CIRCLE = [PX_240, PX_240, PX_240, PX_240];
const BOTH = ['leaf', 'word'];

// ---------- Learn ----------
// Widths follow the shared gutter lines (rule 68): the circle fills the last four columns (a named exception to
// rule 56: it grows and shrinks with the window, but is never larger than at the board's 1480 px, so past that the
// leaf grows and the gutter drifts off its line) and the row is as tall as the circle. The leaf takes the other eight;
// with the word card beside it, the leaf takes the first four and the word card the rest up to the circle, which
// bites it.
const BOARD_W = 1480;
const getCircleW = (total: number): number => Math.min(getSpanW(total, PX_9, PX_12), getSpanW(BOARD_W, PX_9, PX_12));
const getPortX = (total: number): number => total - getCircleW(total);
const getLeafW = (total: number): number => getGutterLine(total, PX_4);
/** How far the word card runs under the circle (140 of the board's 440). */
const getBiteDepth = (total: number): number => Math.round((PX_140 * getCircleW(total)) / PX_440);
const pairGroup: Group = {
  id: 'pair',
  variants: [
    {
      needsAny: BOTH,
      skipWhenHeld: BOTH,
      natW: 1, // (the only group of its band: it takes the whole width)
      parts: [
        {
          id: 'leaf',
          fill: 'leaf',
          rect: (slot, total) => ({ x: 0, y: 0, w: getLeafW(total), h: getCircleW(total) }),
          tone: 's2',
          r: LOOK_CORNERS // (a plain box: the 160 px leaf curve is gone, user 2026-11-24, D16)
        },
        {
          id: 'word',
          fill: 'word',
          rect: (slot, total) => {
            const wordX = getLeafW(total) + LOOK_GUTTER;
            return { x: wordX, y: 0, w: getPortX(total) + getBiteDepth(total) - wordX, h: getCircleW(total) };
          },
          tone: 'sand',
          r: [PX_28, 0, 0, PX_28],
          with: (slot, total) => ({
            bite: {
              x: getPortX(total) + getCircleW(total) / HALF - (getLeafW(total) + LOOK_GUTTER),
              y: getCircleW(total) / HALF,
              r: getCircleW(total) / HALF + LOOK_GUTTER
            }
          })
        },
        {
          id: 'port',
          fill: 'picture',
          tileSymbol: 'sunburst',
          rect: (slot, total) => ({ x: getPortX(total), y: 0, w: getCircleW(total), h: getCircleW(total) }),
          r: CIRCLE
        }
      ]
    }
  ]
};

// the word card is held for Inspiration: the leaf, then the circle
const leafGroup: Group = {
  id: 'leaf',
  variants: [
    {
      needs: ['leaf'],
      needsHeld: ['word'],
      natW: (total) => getSpanW(total, 1, PX_8),
      parts: [
        {
          id: 'leaf',
          fill: 'leaf',
          rect: (slot, total) => ({ x: slot.x, y: 0, w: slot.w, h: getCircleW(total) }),
          tone: 's2',
          r: LOOK_CORNERS
        }
      ]
    }
  ]
};
const portGroup: Group = {
  id: 'port',
  variants: [
    {
      needs: ['leaf'],
      needsHeld: ['word'],
      natW: getCircleW,
      isFixed: true,
      parts: [
        {
          id: 'port',
          fill: 'picture',
          tileSymbol: 'sunburst',
          rect: (slot, total) => ({ x: slot.x, y: 0, w: getCircleW(total), h: getCircleW(total) }),
          r: CIRCLE
        }
      ]
    }
  ]
};

const LEARN: Recipe = {
  key: 'learn',
  roles: { leaf: { card: 'explain' }, word: { card: 'word', gate: 'word-in-learn' } },
  labels: { leaf: 'Learn', word: 'Word' },
  bands: [
    {
      groups: [pairGroup, leafGroup, portGroup]
    }
  ],
  padBottom: 40,
  overflow: ['explain']
};

// ---------- Inspiration ----------
// thirds on the shared gutter lines (rule 68); the three cards are 560 tall (the board's 640, a little shorter: user,
// 2026-11-11), the lead's bite and the foot circle follow the band
const CARD_H = 560;
const INSPIRATION: Recipe = {
  key: 'inspiration',
  roles: {
    word: { card: 'word', gate: 'word-in-inspiration' },
    quote: { card: 'quote' },
    spare: { spare: true }
  },
  labels: { word: 'Word', quote: 'Quote' },
  bands: [
    {
      groups: [
        {
          id: 'k1',
          variants: [
            {
              needs: ['word'],
              natW: (total) => getSpanW(total, 1, PX_4),
              parts: [
                {
                  id: 'panel',
                  fill: 'word',
                  rect: getSlotRect(CARD_H),
                  tone: 's2',
                  r: [PX_28, PX_28, PX_28, PX_200],
                  symbol: 'compass'
                }
              ]
            }
          ]
        },
        {
          id: 'k2',
          variants: [
            {
              needsAny: ['word', 'quote', 'spare'],
              natW: (total) => getSpanW(total, PX_5, PX_8),
              parts: [
                {
                  id: 'lead',
                  fill: 'picture',
                  tileSymbol: 'rosette',
                  rect: getSlotRect(CARD_H),
                  r: LOOK_CORNERS,
                  hasFrame: true,
                  with: (slot) => ({ bite: { x: slot.w / HALF, y: CARD_H + PX_60, r: PX_130 } })
                },
                {
                  id: 'foot',
                  fill: 'picture',
                  tones: { pic: 'tonal-pic' },
                  rect: (slot) => ({ x: slot.x + (slot.w - PX_200) / HALF, y: CARD_H - PX_50, w: PX_200, h: PX_200 }),
                  r: [PX_100, PX_100, PX_100, PX_100],
                  symbol: 'halo'
                }
              ]
            }
          ]
        },
        {
          id: 'k3',
          variants: [
            {
              needs: ['quote'],
              natW: (total) => getSpanW(total, PX_9, PX_12),
              parts: [
                { id: 'quote', fill: 'quote', rect: getSlotRect(CARD_H), tone: 's2', r: [PX_28, PX_28, PX_200, PX_28] }
              ]
            }
          ]
        }
      ]
    }
  ],
  padBottom: -10,
  overflow: ['quote', 'word']
};

// ---------- Look back ----------
// thirds on the shared gutter lines (rule 68); the end bar under the cards is unchanged
const getThirdW = (total: number): number => getSpanW(total, 1, PX_4);
const END_W = 560;
const BACK: Recipe = {
  key: 'back',
  roles: { recap: { card: 'recap' }, shot: { card: 'shot' } },
  labels: { recap: 'Look back', shot: 'New screenshot' },
  bands: [
    // the recap, the gate and a tonal card (a waiting screenshot takes the tonal card's place, plain corners so its
    // buttons are not cut; user, 2026-11-07: not on a shelf above the rows)
    {
      groups: [
        {
          id: 'recap',
          variants: [
            {
              needs: ['recap'],
              natW: getThirdW,
              // (both leaves are pictures: the recap sits on spare art in full colour, the lead; user, 2026-11-07)
              parts: [
                {
                  id: 'recap',
                  fill: 'recap',
                  rect: getSlotRect(PX_400),
                  tone: 's3',
                  r: [PX_140, PX_28, PX_140, PX_28],
                  withArt: true
                }
              ]
            }
          ]
        },
        {
          id: 'gate',
          variants: [
            {
              needs: ['recap'],
              natW: getThirdW,
              parts: [
                {
                  id: 'gate',
                  fill: 'tile',
                  rect: getSlotRect(PX_400),
                  tone: 's2',
                  r: [PX_180, PX_180, PX_28, PX_28],
                  symbol: 'gate'
                }
              ]
            }
          ]
        },
        {
          id: 'tonal',
          variants: [
            {
              needs: ['recap'],
              skipWhenAll: ['shot'],
              natW: getThirdW,
              parts: [
                {
                  id: 'tonal',
                  fill: 'picture',
                  tones: { pic: 'tonal-soft' },
                  rect: getSlotRect(PX_400),
                  // (the recap's leaf mirrored, the same shape as the screenshot card; user, 2026-11-07)
                  r: [PX_28, PX_140, PX_28, PX_140],
                  symbol: 'venn'
                }
              ]
            },
            {
              needs: ['shot'],
              natW: getThirdW,
              // (the recap's leaf, the far left card's, mirrored so the row is symmetric; user, 2026-11-07; it sits on
              // spare art too, made tonal by css: one full-colour picture per set, law 18)
              parts: [
                {
                  id: 'shot',
                  fill: 'shot',
                  rect: getSlotRect(PX_400),
                  tone: 's2',
                  r: [PX_28, PX_140, PX_28, PX_140],
                  withArt: true
                }
              ]
            }
          ]
        }
      ]
    },
    // the end bar, centred under it
    {
      gap: 40,
      groups: [
        {
          id: 'end',
          variants: [
            {
              natW: END_W,
              parts: [
                {
                  id: 'end',
                  fill: 'end',
                  rect: (slot, total) => {
                    const endW = Math.min(END_W, total);
                    return { x: Math.round((total - endW) / HALF), y: 0, w: endW, h: PX_72 };
                  },
                  tone: 'sink',
                  r: [PX_36, PX_36, PX_36, PX_36]
                }
              ]
            }
          ]
        }
      ]
    }
  ],
  padBottom: 48,
  overflow: ['recap']
};

if (typeof module !== 'undefined') module.exports = { BACK, INSPIRATION, LEARN };
