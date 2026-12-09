// caps: none
// Shuttle: Home's colour maths, no Obsidian in it (tested in Node: test/look/look-colour.test.js).
//  - getWhPaletteFor: the palette the settings pick; getWhPaletteVars: one palette -> the --wh- variables Home is
//    drawn with (text colours are picked for contrast).
const { WH_DARK, WH_LIGHT, WH_DEFAULT_DARK, WH_DEFAULT_LIGHT } = require('./look-data.ts');

// ---------- colour helpers ----------
/** A hex colour's channels: how many, each one's width in "RRGGBB", where each starts, and the number base. */
const HEX_CHANNELS = 3;
const HEX_WIDTH = 2;
const HEX_STARTS = Array.from({ length: HEX_CHANNELS }, (_unused, index) => index * HEX_WIDTH);
const HEX_BASE = 16;
/** The largest channel value. */
const CHANNEL_MAX = 255;
// WCAG 2 relative luminance (sRGB): the linear cut-off, the slope below it, the curve above it, and the channel weights
const SRGB_CUT = 0.03928;
const SRGB_SLOPE = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_GAMMA = 2.4;
const LUM_WEIGHT = { red: 0.2126, green: 0.7152, blue: 0.0722 };
const LUM_WEIGHTS = [LUM_WEIGHT.red, LUM_WEIGHT.green, LUM_WEIGHT.blue];
/** WCAG's flare term in the contrast ratio, and the ratio small text needs (AA). */
const CONTRAST_FLARE = 0.05;
const CONTRAST_READABLE = 4.5;

function getWhRgb(hex) {
  const digits = String(hex).replace('#', '');
  return HEX_STARTS.map((start) => parseInt(digits.slice(start, start + HEX_WIDTH), HEX_BASE));
}
function getWhHex(rgb) {
  return (
    '#' +
    rgb
      .map((rgbItem) =>
        Math.max(0, Math.min(CHANNEL_MAX, Math.round(rgbItem)))
          .toString(HEX_BASE)
          .padStart(HEX_WIDTH, '0')
      )
      .join('')
      .toUpperCase()
  );
}
function getWhMix(first, second, text) {
  const list = getWhRgb(first),
    offsetY = getWhRgb(second);
  return getWhHex(list.map((entry, index) => entry + (offsetY[index] - entry) * text));
}
function getWhLum(hex) {
  const linear = getWhRgb(hex).map((channel) => {
    const value = channel / CHANNEL_MAX;
    return value <= SRGB_CUT ? value / SRGB_SLOPE : Math.pow((value + SRGB_OFFSET) / SRGB_SCALE, SRGB_GAMMA);
  });
  return linear.reduce((sum, value, index) => sum + LUM_WEIGHTS[index] * value, 0);
}
function getWhContrast(first, second) {
  const item = getWhLum(first),
    offsetY = getWhLum(second);
  return (Math.max(item, offsetY) + CONTRAST_FLARE) / (Math.min(item, offsetY) + CONTRAST_FLARE);
}
function getWhRgba(hex, first) {
  return 'rgba(' + getWhRgb(hex).join(', ') + ', ' + first + ')';
}
// The first candidate that reads on `ground` (4.5:1); otherwise the best of them.
function getWhReadable(ground, candidates) {
  let best = candidates[0],
    bestC = 0;
  for (const candidate of candidates) {
    const key = getWhContrast(candidate, ground);
    if (key >= CONTRAST_READABLE) return candidate;
    if (key > bestC) {
      best = candidate;
      bestC = key;
    }
  }
  return best;
}

// ---------- colour roles: the colours Home used to write in by hand ----------
/** The brand ochre on a dark ground; its deeper twin on a light one (deepened per palette until it reads). */
const WH_OCHRE_DARK = '#C9A060';
const WH_OCHRE_LIGHT = '#8A6A2E';
/** The cream for words over pictures, and its dimmer partner. */
const WH_ON_PICTURE = '#EFE8DA';
const WH_ON_PICTURE_DIM = '#D9D3C7';
/** A dark ground's sink sits this many points of HSL lightness (0-100) below it. */
const WH_SINK_STEP = 3;
const PERCENT = 100;
const OCHRE_STEP = 0.5;
const HALF = 0.5;
/** Hue maths: degrees per sixth of the wheel (and per twelfth's pair), the sixths in a turn and the twelfths. */
const HUE = { sixth: 60, half: 30, sixths: 6, twelfths: 12 };
/** Where green and blue sit on the wheel, in sixths from red. */
const HUE_AT = { green: 2, blue: 4 };
/** Each channel's phase in the twelfths, and the two corners of the ramp that turns hue into a channel. */
const HSL_PHASE = { red: 0, green: 8, blue: 4 };
const HSL_RAMP = { rise: 3, fall: 9 };

/** A hex colour as hue (0-360), saturation (0-1) and lightness (0-100). */
function getWhHsl(hex) {
  const [red, green, blue] = getWhRgb(hex).map((channel) => channel / CHANNEL_MAX);
  const high = Math.max(red, green, blue),
    low = Math.min(red, green, blue),
    mid = (high + low) * HALF,
    span = high - low;
  let hue = 0;
  if (span) {
    if (high === red) hue = ((green - blue) / span + (green < blue ? HUE.sixths : 0)) * HUE.sixth;
    else if (high === green) hue = ((blue - red) / span + HUE_AT.green) * HUE.sixth;
    else hue = ((red - green) / span + HUE_AT.blue) * HUE.sixth;
  }
  return { hue, sat: span ? span / (1 - Math.abs(mid / HALF - 1)) : 0, light: mid * PERCENT };
}
function getWhFromHsl(hue, sat, light) {
  const lit = light / PERCENT,
    chroma = sat * (1 - Math.abs(lit / HALF - 1));
  const getChannel = (phase) => {
    const turn = (phase + hue / HUE.half) % HUE.twelfths;
    return lit - chroma * HALF * Math.max(-1, Math.min(turn - HSL_RAMP.rise, HSL_RAMP.fall - turn, 1));
  };
  return getWhHex([HSL_PHASE.red, HSL_PHASE.green, HSL_PHASE.blue].map((phase) => getChannel(phase) * CHANNEL_MAX));
}
/** The ground a little darker, same hue and saturation. */
function getWhSink(ground) {
  const parts = getWhHsl(ground);
  return getWhFromHsl(parts.hue, parts.sat, Math.max(0, parts.light - WH_SINK_STEP));
}
/** The light-board ochre: #8A6A2E, made deeper in lightness only, until it reads 4.5:1 on the ground. */
function getWhOchreOn(ground) {
  const parts = getWhHsl(WH_OCHRE_LIGHT);
  let light = parts.light,
    ochre = WH_OCHRE_LIGHT;
  while (getWhContrast(ochre, ground) < CONTRAST_READABLE && light > 0) {
    light -= OCHRE_STEP;
    ochre = getWhFromHsl(parts.hue, parts.sat, light);
  }
  return ochre;
}

/** The cream words over the teal card's fade (--tp-l2-cream in the CSS). */
const WH_CARD_CREAM = '#FAF6EE';
/** The lightness (0-100) the deep second colour starts from: Coral's old #1e3d3d. */
const WH_DEEP_SECOND_LIGHT = 17.8;
/** A deep fill never goes below this lightness, so a failing palette ends the search. */
const WH_DEEP_FLOOR = 4;
const DEEP_STEP = 0.25;

/** A colour at the given lightness or darker, same hue and saturation, darkened until `ok` says its hex is fine. */
function getWhDeepened(hex, startLight, isOk) {
  const parts = getWhHsl(hex);
  let light = Math.min(parts.light, startLight),
    deep = getWhFromHsl(parts.hue, parts.sat, light);
  while (!isOk(deep) && light > WH_DEEP_FLOOR) {
    light -= DEEP_STEP;
    deep = getWhFromHsl(parts.hue, parts.sat, light);
  }
  return deep;
}
/** The deep second colour under the teal card's picture fade: lightness only, cream words on it read 4.5:1 (contrast
 * rule). */
function getWhDeepVars(part) {
  const isCreamReadable = (hex) => getWhContrast(WH_CARD_CREAM, hex) >= CONTRAST_READABLE;
  return { '--wh-second-deep': getWhDeepened(part.teal, WH_DEEP_SECOND_LIGHT, isCreamReadable) };
}

/** The roles for what Home used to write in: the darkest tone, the brand ochre, words over pictures, the fade. */
function getWhRoleVars(part, isDark, inner) {
  return {
    '--wh-sink': isDark ? getWhSink(part.ground) : inner,
    '--wh-ochre': isDark ? WH_OCHRE_DARK : getWhOchreOn(part.ground),
    '--wh-on-picture': WH_ON_PICTURE,
    '--wh-on-picture-dim': WH_ON_PICTURE_DIM,
    // the fade is the ground; on a light palette the ink, because the words over pictures are cream
    '--wh-fade': isDark ? part.ground : part.ink
  };
}

function getWhPalette(list, identifier, fallback) {
  return list.find((entry) => entry.id === identifier) || list.find((entry) => entry.id === fallback);
}

// follow = use the dark palette when Obsidian is dark and the light one when it is light; otherwise always the one
// `base` names (dark or light).
function getWhPaletteFor(settings, obsidianDark) {
  const text = settings || {};
  const light = text.follow !== false ? !obsidianDark : text.base === 'light';
  const palette = light
    ? getWhPalette(WH_LIGHT, text.light, WH_DEFAULT_LIGHT)
    : getWhPalette(WH_DARK, text.dark, WH_DEFAULT_DARK);
  return getWhWithAccent(palette, text.accent);
}

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;
/** The palette with the user's own accent (the Colours page) as its lead; the same palette when none. */
function getWhWithAccent(palette, accent) {
  return typeof accent === 'string' && HEX_COLOUR.test(accent) ? { ...palette, accent } : palette;
}

/** How far each derived colour mixes toward the text (or white / black) when the palette does not name it. */
const WH_MIX = {
  inner: 0.08,
  line: 0.14,
  muted: 0.74,
  dim: 0.56,
  clockDim: 0.42,
  ridgeBack: 0.1,
  moonHi: 0.2,
  moonLo: 0.55,
  tileInner: 0.14
};
/** The see-through of the two edge lines, and the luminance under which a ground counts as dark. */
const WH_EDGE_ALPHA = { edge: 0.3, edge2: 0.4 };
const WH_DARK_LUM = 0.3;

// The dimmest softening of `ink` on `ground` that still reads (4.5:1): the dim line on a card filled with the second
// colour. Starts at the usual 0.7 and firms up in steps; at 1 it is the ink itself.
const WH_DIM_START = 0.7;
const WH_DIM_STEP = 0.025;
function getWhDimOn(ground, ink) {
  for (let strength = WH_DIM_START; strength < 1; strength += WH_DIM_STEP) {
    const mixed = getWhMix(ground, ink, strength);
    if (getWhContrast(mixed, ground) >= CONTRAST_READABLE) return mixed;
  }
  return ink;
}

// The phone row sub-line is the text softened over the card (0.6, as ever). Where that does not read 4.5:1 on the
// card it firms up toward the text in steps (same hue); where it already reads, it is left exactly as it was.
const WH_ROW_SUB_START = 0.6;
const WH_ROW_SUB_STEP = 0.025;
function getWhRowSub(card, ink) {
  for (let strength = WH_ROW_SUB_START; strength < 1; strength += WH_ROW_SUB_STEP) {
    const mixed = getWhMix(card, ink, strength);
    if (getWhContrast(mixed, card) >= CONTRAST_READABLE) return mixed;
  }
  return ink;
}

// The filter icon on the lead pill is the palette text. Where that stands 3:1 off the lead it stays as it was; where it
// does not, its lightness moves (same hue and saturation) away from the lead until it does.
const WH_ICON_CONTRAST = 3;
const WH_ICON_STEP = 1;
function getWhIconOn(lead, ink) {
  if (getWhContrast(ink, lead) >= WH_ICON_CONTRAST) return ink;
  const parts = getWhHsl(ink),
    first = getWhLum(ink) >= getWhLum(lead) ? 1 : -1;
  // away from the lead first; when that runs out of lightness (an ink already near black or white), the other way
  for (const heading of [first, -first]) {
    for (
      let light = parts.light + heading * WH_ICON_STEP;
      light >= 0 && light <= PERCENT;
      light += heading * WH_ICON_STEP
    ) {
      const moved = getWhFromHsl(parts.hue, parts.sat, light);
      if (getWhContrast(moved, lead) >= WH_ICON_CONTRAST) return moved;
    }
  }
  return ink;
}

// One palette -> the variables the CSS reads. Colours the board names stay as drawn; text on a fill is picked to be
// readable.
function getWhPaletteVars(part) {
  const isDark = getWhLum(part.ground) < WH_DARK_LUM;
  const inner = part.inner || getWhMix(part.panel, part.text, WH_MIX.inner);
  const muted = part.muted || getWhMix(part.ground, part.text, WH_MIX.muted);
  const dim = part.dim || getWhMix(part.ground, part.text, WH_MIX.dim);
  const light = [part.onAccent, part.text, '#F4F1EA', '#FFFFFF'],
    inkish = [part.ink, '#161616', '#000000'];
  const onTeal = getWhReadable(part.teal, light.concat(inkish));
  const onSecond = getWhReadable(part.second, inkish.concat(light));
  const onText = getWhReadable(part.text, [part.ground, part.ink, '#161616', '#FFFFFF']);
  const onInk = getWhReadable(part.ink, [part.text, part.paper, '#FFFFFF', '#161616']);
  const onAccent = getWhReadable(part.accent, [part.onAccent].concat(light, inkish));
  const shell = part.paper,
    stone = part.second;
  const record = {
    '--wh-ground': part.ground,
    '--wh-panel': part.panel,
    '--wh-banner': part.sky,
    '--wh-inner': inner,
    '--wh-line': part.rule || getWhMix(part.panel, part.text, WH_MIX.line),
    '--wh-text': part.text,
    '--wh-muted': muted,
    '--wh-dim': dim,
    // the label colour: the second colour when it reads on a panel, otherwise the muted text colour
    '--wh-stone': getWhReadable(part.panel, [part.second, muted, part.text]),
    '--wh-second': part.second,
    '--wh-on-second': onSecond,
    '--wh-on-second-dim': getWhDimOn(part.second, onSecond),
    '--wh-paper': part.paper,
    '--wh-ink': part.ink,
    '--wh-accent': part.accent,
    '--wh-on-accent': onAccent,
    // text on a button filled with on-accent
    '--wh-on-accent-ink': getWhReadable(onAccent, [part.ink, part.ground, part.text, '#161616', '#FFFFFF']),
    // accent as small text on paper
    '--wh-mark': getWhContrast(part.accent, part.paper) >= CONTRAST_READABLE ? part.accent : part.ink,
    '--wh-teal': part.teal,
    '--wh-on-teal': onTeal,
    '--wh-on-text': onText,
    '--wh-on-ink': onInk,
    '--wh-clock-dim': part.clockDim || getWhMix(part.sky, part.text, WH_MIX.clockDim),
    '--wh-hold': part.hold || dim,
    '--wh-outline': isDark ? part.paper : part.text, // the thin-note arch's outline
    '--wh-edge': getWhRgba(part.line, WH_EDGE_ALPHA.edge),
    '--wh-edge2': getWhRgba(part.line, WH_EDGE_ALPHA.edge2),
    '--wh-box-bg': part.boxBg,
    '--wh-shadow': isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(40, 30, 20, 0.2)',
    '--wh-ridge': part.ridge,
    '--wh-ridge-back': getWhMix(part.sky, part.text, WH_MIX.ridgeBack),
    '--wh-moon': part.moon,
    '--wh-moon-hi': part.moonHi || getWhMix(part.moon, '#FFFFFF', WH_MIX.moonHi),
    '--wh-moon-lo': part.moonLo || getWhMix(part.moon, '#000000', WH_MIX.moonLo),
    '--wh-line-art': part.line,
    '--wh-row-sub': getWhRowSub(part.panel, part.text),
    '--wh-on-lead-icon': getWhIconOn(part.accent, part.text)
  };
  Object.assign(record, getWhRoleVars(part, isDark, inner), getWhDeepVars(part));
  const fills = { coral: part.accent, teal: part.teal, shell: shell, stone: stone };
  const readableOn = { coral: [onAccent], teal: [onTeal], stone: [onSecond], shell: inkish.concat(light) };
  return Object.assign(record, getWhTileVars(fills, readableOn));
}

/** The three tile variables of each tile fill: the fill, the text on it and the inner tone. */
function getWhTileVars(fills, readableOn) {
  const record = {};
  for (const k of Object.keys(fills)) {
    const file = fills[k],
      enabled = getWhReadable(file, readableOn[k]);
    record['--wh-t-' + k] = file;
    record['--wh-t-on-' + k] = enabled;
    record['--wh-t-inner-' + k] = getWhMix(file, enabled, WH_MIX.tileInner);
  }
  return record;
}

if (typeof module !== 'undefined')
  module.exports = {
    getWhMix,
    getWhLum,
    getWhContrast,
    getWhRgba,
    getWhReadable,
    getWhPalette,
    getWhPaletteFor,
    getWhWithAccent,
    getWhPaletteVars
  };
