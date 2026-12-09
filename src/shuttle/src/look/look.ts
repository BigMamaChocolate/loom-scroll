// caps: local-model
// Shuttle: Home's look and feed settings, no Obsidian in it (tested in Node: test/look/look.test.js). One door for the
// three parts: look-data (palettes, images, tones, card types), look-colour (colour maths, palette variables) and
// look-settings (data.json -> safe settings, the feed order).
const {
  WH_DARK,
  WH_LIGHT,
  WH_DEFAULT_DARK,
  WH_KEPT_DARK,
  WH_DEFAULT_LIGHT,
  WH_IMAGES,
  WH_TONES,
  WH_FEED_TYPES,
  WH_SHAPE_LOOK,
  WH_TYPE_IDS
} = require('./look-data.ts');
const {
  getWhMix,
  getWhLum,
  getWhContrast,
  getWhRgba,
  getWhReadable,
  getWhPalette,
  getWhPaletteFor,
  getWhPaletteVars
} = require('./look-colour.ts');
const {
  WH_SETTINGS_KEYS,
  getWhDefaultSettings,
  getWhNormalizeSettings,
  getWhUnknownKeys,
  getSettingsVersion,
  getWhCleanParts,
  getWhCleanArt,
  getWhCleanLabelCacheRaw,
  getWhDraftDefaults,
  getWhCleanDraft,
  getWhEngineDefaults,
  getWhCleanEngine,
  getWhFilingDefaults,
  getWhCleanFiling,
  getWhCleanAway,
  getWhFeedOrder,
  getWhFeedChanged,
  getWhMoveType
} = require('./look-settings.ts');

// the names older callers use (parts.ts, settings-parts.ts)
const whCleanDraft = getWhCleanDraft,
  whCleanEngine = getWhCleanEngine;

if (typeof module !== 'undefined')
  module.exports = {
    WH_DARK,
    WH_LIGHT,
    WH_DEFAULT_DARK,
    WH_KEPT_DARK,
    WH_DEFAULT_LIGHT,
    WH_IMAGES,
    WH_TONES,
    WH_FEED_TYPES,
    WH_SHAPE_LOOK,
    WH_TYPE_IDS,
    getWhMix,
    getWhLum,
    getWhContrast,
    getWhRgba,
    getWhReadable,
    getWhPalette,
    getWhPaletteFor,
    getWhPaletteVars,
    WH_SETTINGS_KEYS,
    getWhDefaultSettings,
    getWhNormalizeSettings,
    getWhUnknownKeys,
    getSettingsVersion,
    getWhCleanParts,
    getWhCleanArt,
    getWhCleanLabelCacheRaw,
    getWhDraftDefaults,
    getWhCleanDraft,
    whCleanDraft,
    getWhEngineDefaults,
    getWhCleanEngine,
    whCleanEngine,
    getWhFilingDefaults,
    getWhCleanFiling,
    whCleanFiling: getWhCleanFiling,
    getWhCleanAway,
    getWhFeedOrder,
    getWhFeedChanged,
    getWhMoveType
  };
