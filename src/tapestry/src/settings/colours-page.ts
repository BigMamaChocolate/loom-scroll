// caps: none
// Tapestry (view): the Colours page of the Personal settings, as the approved mock: one hint line, the follow
// switch, the dark palettes and the light palettes, both always open. Dark
// and Light sit on the same page; there is no Dark / Light toggle (picking a palette in a group still sets that
// mode, as before). The picture beside it is a small live Home (the only
// Settings page with a picture). The tab does the saving (save, chooseMode) it always did.
// Tested in Node: tapestry/test/settings/colours-page.test.js.
const {
  WH_DARK,
  WH_LIGHT,
  WH_DEFAULT_DARK,
  WH_DEFAULT_LIGHT,
  WH_FEED_TYPES,
  getWhPalette
} = require('../../../shuttle/src/look/look.ts');
const { getWhWithAccent } = require('../../../shuttle/src/look/look-colour.ts');
const { drawHint, drawBox, drawLineRow, drawFieldRow, drawButtons } = require('./page-controls.ts');
const { getHomeSide } = require('./home-picture.ts');
const { getHomeCards, getColoursCaption } = require('./picture-sample-cards.ts');
const { getWhObsidianDark } = require('./settings-helpers.ts');
const { getCardRows } = require('./card-rows.ts');

const FOLLOW_LABEL = "Follow Obsidian's light and dark";

/** @returns the words under the title: what Home does with the two palettes */
function getColoursHint(settings: any): string {
  if (settings.follow)
    return 'Home wears your dark palette when Obsidian is dark, and your light one when it is light.';
  return (
    'Home always wears your ' +
    (settings.base === 'light' ? 'light' : 'dark') +
    ' palette. Pick a light palette below to change it, or turn Follow on.'
  );
}

/** @returns the picture's palette, whether it is light, and its caption */
function getColoursPicture(settings: any) {
  const isLight = !settings.follow && settings.base === 'light';
  const palette = getWhWithAccent(
    isLight
      ? getWhPalette(WH_LIGHT, settings.light, WH_DEFAULT_LIGHT)
      : getWhPalette(WH_DARK, settings.dark, WH_DEFAULT_DARK),
    settings.accent
  );
  return { palette, isLight, caption: getColoursCaption({ isLight, name: palette.name }) };
}

/** @returns 'dark' or 'light': the one family Home wears now, decided as Home does (follow is on unless it is false) */
function getMarkedFamily(settings: any, isObsidianDark: boolean): string {
  const isLight = settings.follow !== false ? !isObsidianDark : settings.base === 'light';
  return isLight ? 'light' : 'dark';
}

// the sheet is ink, surface, sand, teal, rust; the tile shows surface, ink, teal, rust, sand, as the mock
const INK = 0;
const SURFACE = 1;
const SAND = 2;
const TEAL = 3;
const RUST = 4;
const SWATCH_ORDER = [SURFACE, INK, TEAL, RUST, SAND];
function getSwatchColours(sheet: string[]): string[] {
  return sheet.length === SWATCH_ORDER.length ? SWATCH_ORDER.map((index) => sheet[index]) : sheet;
}

/** One palette family's tiles: a swatch of its colours and its name; a click picks it and that mode. */
function drawTiles(
  tab: any,
  body: any,
  group: { list: any[]; current: string; key: string; defId: string; isMarked: boolean }
): void {
  const { list, current, key, defId, isMarked } = group;
  const grid = body.createDiv({ cls: 'wh-pg-tiles', attr: { role: 'group', 'aria-label': key + ' palette' } });
  for (const entry of list) {
    const isCurrent = isMarked && entry.id === current;
    const tile = grid.createEl('button', {
      cls: 'wh-pg-tile' + (isCurrent ? ' is-on' : ''),
      attr: {
        type: 'button',
        'aria-pressed': isCurrent ? 'true' : 'false',
        'data-k': key + '-' + entry.id,
        title: entry.name + (entry.id === defId ? ' (default). ' : '. ') + entry.note
      }
    });
    const swatch = tile.createSpan({ cls: 'wh-pg-swatch', attr: { 'aria-hidden': 'true' } });
    for (const colour of getSwatchColours(entry.sheet)) swatch.createSpan({ attr: { style: 'background:' + colour } });
    tile.createSpan({ cls: 'wh-pg-tile-name', text: entry.name });
    tile.addEventListener('click', () => tab.chooseMode(key, { [key]: entry.id }));
  }
}

function drawColours(tab: any, body: any, getDark: () => boolean): void {
  const settings = tab.plugin.settings;
  const marked = getMarkedFamily(settings, getDark());
  drawHint(body, getColoursHint(settings));
  const follow = drawLineRow(drawBox(body), FOLLOW_LABEL);
  tab.switchBtn(follow, {
    isOn: settings.follow,
    label: FOLLOW_LABEL,
    key: 'follow',
    onClick: () => tab.save({ follow: !settings.follow })
  });
  body.createDiv({ cls: 'wh-pg-label', text: 'Dark palette' });
  drawTiles(tab, body, {
    list: WH_DARK,
    current: settings.dark,
    key: 'dark',
    defId: WH_DEFAULT_DARK,
    isMarked: marked === 'dark'
  });
  body.createDiv({ cls: 'wh-pg-label', text: 'Light palette' });
  drawTiles(tab, body, {
    list: WH_LIGHT,
    current: settings.light,
    key: 'light',
    defId: WH_DEFAULT_LIGHT,
    isMarked: marked === 'light'
  });
  drawAccent(tab, body);
}

/** Obsidian's plain colour picker for the lead colour, and a way back to the palette's own. */
function drawAccent(tab: any, body: any): void {
  const settings = tab.plugin.settings;
  const palette = getColoursPicture(settings).palette;
  drawFieldRow(drawBox(body), {
    label: 'Accent colour',
    type: 'color',
    value: settings.accent || palette.accent,
    key: 'accent',
    onChange: (hex) => tab.save({ accent: hex })
  });
  if (settings.accent)
    drawButtons(body, [
      { label: 'Use the palette colour', key: 'accent-reset', onClick: () => tab.save({ accent: '' }) }
    ]);
}

/** @returns the Colours page */
function getColoursPage(tab: any, values: any, getDark: () => boolean = getWhObsidianDark) {
  const getPicture = () => getColoursPicture(tab.plugin.settings);
  return {
    id: 'colours',
    title: 'Colours',
    getValue: () => values.colours,
    draw: (body) => drawColours(tab, body, getDark),
    drawSide: getHomeSide(tab, {
      getPalette: () => getPicture().palette,
      getIsLight: () => getPicture().isLight,
      getCards: () => getHomeCards(getCardRows(tab.plugin.settings.feed, WH_FEED_TYPES)),
      getCaption: () => getPicture().caption
    })
  };
}

if (typeof module !== 'undefined') module.exports = { getColoursPage, getColoursPicture, getMarkedFamily };
