// caps: none
// Shuttle: Home's look data, no Obsidian in it (tested in Node: test/look/look-data.test.js).
//  - WH_DARK / WH_LIGHT: the ten palettes from canvas board 6 (Coral Shell is the dark default, Tropical the
//    light one).
//  - WH_IMAGES, WH_TONES: the banner image choices and the four card fills.
//  - WH_FEED_TYPES: the 14 card types of board 12, in moment order; WH_SHAPE_LOOK: each shape's glyph and bar.

// ---------- palettes (board 6). sheet = the family's five colours as on the inspiration sheet ----------
const WH_DARK = [
  {
    id: 'coral',
    name: 'Coral Shell',
    note: 'Coral red on warm ink and shell, a little deep teal.',
    sheet: ['#D1D1CD', '#23201D', '#B8B0A4', '#2D5A5A', '#902818'],
    ground: '#141312',
    panel: '#272522',
    accent: '#BC3323',
    onAccent: '#E6E4DE',
    paper: '#D1D1CD',
    ink: '#23201D',
    second: '#B8B0A4',
    text: '#E6E2DA',
    sky: '#1D1B19',
    ridge: '#2D5A5A',
    moon: '#BC3323',
    line: '#E6E2DA',
    boxBg: 'rgba(20,19,18,0.58)',
    teal: '#2D5A5A',
    inner: '#3A3732',
    rule: '#4D4942',
    muted: '#AFACA6',
    dim: '#928F8A',
    clockDim: '#716F6A',
    hold: '#928F8A',
    moonHi: '#C25A44',
    moonLo: '#3A1610'
  },
  {
    id: 'exotic',
    name: 'Exotic',
    note: 'Copper and tan on ink, slate in between.',
    sheet: ['#C47038', '#CDAE90', '#D5D5D2', '#5A6670', '#1A1D22'],
    ground: '#0F1114',
    panel: '#1E2228',
    accent: '#C47038',
    onAccent: '#191B1E',
    paper: '#CDAE90',
    ink: '#1A1D22',
    second: '#9AA6B0',
    text: '#E2E2DF',
    sky: '#16181D',
    ridge: '#262C33',
    moon: '#A9612F',
    line: '#E2E2DF',
    boxBg: 'rgba(15,17,20,0.58)',
    teal: '#5A6670',
    inner: '#2D333C',
    rule: '#3C4450',
    dim: '#898A8A'
  },
  {
    id: 'wild',
    name: 'Wild',
    note: 'Oxblood, slate and sand on black.',
    sheet: ['#D9BFA6', '#474B50', '#1C1C1C', '#4A3A26', '#4A1A16'],
    ground: '#131211',
    panel: '#262421',
    accent: '#BA3632',
    onAccent: '#D9BFA6',
    paper: '#D9BFA6',
    ink: '#1C1C1C',
    second: '#474B50',
    text: '#E6DCD0',
    sky: '#1B1A18',
    ridge: '#2A2622',
    moon: '#6A2A22',
    line: '#D9BFA6',
    boxBg: 'rgba(18,18,18,0.58)',
    teal: '#474B50',
    inner: '#393631',
    rule: '#4C4841',
    dim: '#928B84'
  },
  {
    id: 'modern',
    name: 'Modern',
    note: 'Wine and bone on near-black.',
    sheet: ['#5A2A33', '#1E1C1C', '#D8D2CE', '#163A33', '#4A3626'],
    ground: '#151312',
    panel: '#282523',
    accent: '#96525B',
    onAccent: '#F0EBE8',
    paper: '#D8D2CE',
    ink: '#1E1C1C',
    second: '#1C5245',
    text: '#E8E4E1',
    sky: '#1D1B19',
    ridge: '#2A2626',
    moon: '#7A3A44',
    line: '#D8D2CE',
    boxBg: 'rgba(20,19,19,0.58)',
    teal: '#1C5245',
    inner: '#3B3734',
    rule: '#4E4945',
    dim: '#94908E'
  },
  {
    id: 'terra',
    name: 'Terra',
    note: 'Moss and sand on charcoal.',
    sheet: ['#A39886', '#1C3A33', '#5D6E4E', '#1C1C1C', '#5E5E5E'],
    ground: '#131211',
    panel: '#262521',
    accent: '#5D6E4E',
    onAccent: '#F0EDE6',
    paper: '#A39886',
    ink: '#1C1C1C',
    second: '#5C6055', // the old flat #5E5E5E, now carrying the moss tint (no dead grey)
    text: '#E4E0D8',
    sky: '#1B1A18',
    ridge: '#2A2A2A',
    moon: '#8A8270',
    line: '#E4E0D8',
    boxBg: 'rgba(18,18,18,0.58)',
    teal: '#2A4F48',
    inner: '#393831',
    rule: '#4C4B41',
    dim: '#908E88'
  },
  {
    id: 'earth',
    name: 'Earth',
    note: 'Clay and cloud on deep navy.',
    sheet: ['#0F2E55', '#4E5446', '#A9785A', '#5F6B78', '#E3DFD6'],
    ground: '#0E1420',
    panel: '#192439',
    accent: '#A9785A',
    onAccent: '#141A22',
    paper: '#E3DFD6',
    ink: '#141A22',
    second: '#5F6B78',
    text: '#E3DFD6',
    sky: '#131B2B',
    ridge: '#22303F',
    moon: '#A9785A',
    line: '#E3DFD6',
    boxBg: 'rgba(14,20,32,0.58)',
    teal: '#1C4889',
    inner: '#243452',
    rule: '#2F446B',
    dim: '#8E8E8D'
  }
];
const WH_LIGHT = [
  {
    id: 'land',
    name: 'Land',
    note: 'Navy on cream and warm stone.',
    sheet: ['#DDD5C3', '#C9B99D', '#9A9C98', '#333C44', '#0E1A33'],
    ground: '#DDD5C3',
    panel: '#EEE9DE',
    accent: '#0E1A33',
    onAccent: '#EDE7DA',
    paper: '#F7F4EC',
    ink: '#1F2630',
    second: '#B4B6B1',
    text: '#1F2630',
    sky: '#E9E2D3',
    ridge: '#CDBFA4',
    moon: '#EADFC8',
    line: '#1F2630',
    boxBg: 'rgba(255,255,255,0.62)',
    teal: '#87774E',
    dim: '#676868'
  },
  {
    id: 'stone',
    name: 'Stone',
    note: 'Graphite on pale marble and sky.',
    sheet: ['#2E2E2E', '#7A7A76', '#D6D6D6', '#6E8290', '#B9C8D2'],
    ground: '#D9D9D3',
    panel: '#EDEDEB',
    accent: '#2E2E2E',
    onAccent: '#F2F2F2',
    paper: '#F7F7F6',
    ink: '#222222',
    second: '#B9C8D2',
    text: '#222222',
    sky: '#E4E6E8',
    ridge: '#B9C8D2',
    moon: '#F4F6F8',
    line: '#2E2E2E',
    boxBg: 'rgba(255,255,255,0.62)',
    teal: '#6E8290',
    dim: '#686865'
  },
  {
    id: 'regal',
    name: 'Regal',
    note: 'Sapphire and gilt on pearl.',
    sheet: ['#0F2A5C', '#4B0F48', '#B07A45', '#D9D2C3', '#DCDCE0'],
    ground: '#D9D2C3',
    panel: '#ECE8E0',
    accent: '#0F2A5C',
    onAccent: '#F2EEE6',
    paper: '#F7F5F0',
    ink: '#1C1E2A',
    second: '#B07A45',
    text: '#1C1E2A',
    sky: '#E6E1D6',
    ridge: '#C9BFAA',
    moon: '#E8D6BC',
    line: '#1C1E2A',
    boxBg: 'rgba(255,255,255,0.62)',
    teal: '#731970',
    dim: '#686667'
  },
  {
    id: 'tropical',
    name: 'Tropical',
    note: 'Rust and gold on warm paper.',
    sheet: ['#C4562A', '#3F5F22', '#3A3631', '#C9A060', '#3C6A62'],
    ground: '#E8DFCF',
    panel: '#F3EEE4',
    accent: '#A8461F',
    onAccent: '#FAF6EE',
    paper: '#FAF6EE',
    ink: '#2A2622',
    second: '#C9A060',
    text: '#2A2622',
    sky: '#EFE6D6',
    ridge: '#C9A060',
    moon: '#EBD3A8',
    line: '#2A2622',
    boxBg: 'rgba(255,255,255,0.62)',
    teal: '#4E857D',
    dim: '#6E6960'
  }
];
// WH_DEFAULT_DARK is the starter palette: only a fresh install (no saved settings at all) gets it.
// WH_KEPT_DARK is what an install that already has settings but no usable palette choice keeps: the old default.
const WH_DEFAULT_DARK = 'wild',
  WH_KEPT_DARK = 'coral',
  WH_DEFAULT_LIGHT = 'tropical';

// The banner picture choices: the palette's plain colour, or your own image. "own" points at an image in the vault.
const WH_IMAGES = [
  { id: 'plain', name: 'Plain' },
  { id: 'own', name: 'Your own image' }
];

// The four fill colours a feed card can take (board 12). "usual" = the colour its card type already has.
const WH_TONES = [
  { id: 'coral', name: 'Coral' },
  { id: 'teal', name: 'Deep teal' },
  { id: 'shell', name: 'Shell' },
  { id: 'stone', name: 'Stone' }
];

// ---------- the feed card types (board 12), in moment order ----------
// usual = the palette colour the card already has; outline = drawn as an outline unless the user gives it a colour.
// Each look is read off its row in card-types.ts.
const WH_FEED_TYPE_LOOKS = require('./card-types.ts')
  .CARD_TYPES.filter((cardType) => cardType.look)
  .map((cardType) => ({ id: cardType.id, ...cardType.look }))
  .concat(require('./look-sort.ts').WH_SORT_LOOKS);
// The default order is page-order.ts's WH_DEFAULT_TYPE_ORDER (read off card-types.ts); this list only holds each
// type's look.
const WH_DEFAULT_TYPES = require('../home/page-order.ts').WH_DEFAULT_TYPE_ORDER;
const WH_FEED_TYPES = WH_DEFAULT_TYPES.map((whDefaultTypesitem) =>
  WH_FEED_TYPE_LOOKS.find((whFeedTypeLooksitem) => whFeedTypeLooksitem.id === whDefaultTypesitem)
)
  .filter(Boolean)
  .concat(WH_FEED_TYPE_LOOKS.filter((whFeedTypeLooksitem) => !WH_DEFAULT_TYPES.includes(whFeedTypeLooksitem.id)));
// The small glyph and the preview bar for each shape (board 12).
const WH_SHAPE_LOOK = {
  plain: { g: '6px', bar: '12px' },
  swept: { g: '6px 14px 6px 6px', bar: '12px 22px 12px 12px' },
  leaf: { g: '14px 4px 14px 4px', bar: '20px 6px 20px 6px' },
  arch: { g: '14px 14px 4px 4px', bar: '20px 20px 8px 8px' },
  pill: { g: '999px', bar: '999px' },
  circle: { g: '50%', bar: '999px', w: '22px' },
  roundEnd: { g: '11px 4px 4px 11px', bar: '20px 8px 8px 20px' },
  speech: { g: '8px 8px 8px 2px', bar: '12px 12px 12px 3px' },
  frame: { g: '6px', bar: '12px', frame: true }
};
const WH_TYPE_IDS = WH_FEED_TYPES.map((whFeedTypesitem) => whFeedTypesitem.id);

if (typeof module !== 'undefined')
  module.exports = {
    WH_DARK,
    WH_LIGHT,
    WH_DEFAULT_DARK,
    WH_KEPT_DARK,
    WH_DEFAULT_LIGHT,
    WH_IMAGES,
    WH_TONES,
    WH_FEED_TYPE_LOOKS,
    WH_FEED_TYPES,
    WH_SHAPE_LOOK,
    WH_TYPE_IDS
  };
