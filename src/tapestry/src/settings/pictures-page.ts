// caps: none
// Tapestry (view): the Pictures page of the Personal settings, as the approved mock: one hint line and three boxes of
// rows (Banner image, Clock picture / Art folder, "Fill empty cards with a picture", Which cards / Fix a badly cut
// picture), each row opening its own page. The fill switch is the one control that sits on this page itself.
// Tested in Node: tapestry/test/settings/pictures-page.test.js.
const { getWhCleanArt } = require('../../../shuttle/src/look/look.ts');
const { drawHint, drawBox, drawLineRow } = require('./page-controls.ts');
const { drawPageRow } = require('./list-and-pages.ts');
const { getBannerPage } = require('./banner-pages.ts');
const { getArtPage, getArtCardsPage } = require('./art-pages.ts');
const { getPlacePage } = require('./place-page.ts');

const HINT = 'Banner, clock and the pictures that fill empty cards.';
const FILL_LABEL = 'Fill empty cards with a picture';

/** The fill switch row: the same art.fallback as before. */
function drawFillRow(tab: any, box: any): void {
  const art = tab.plugin.settings.art || getWhCleanArt(null);
  const row = drawLineRow(box, FILL_LABEL);
  tab.switchBtn(row, {
    isOn: art.fallback,
    label: FILL_LABEL,
    key: 'art-fallback',
    onClick: () => tab.saveArtPatch(art, { fallback: !art.fallback })
  });
}

/** @returns the Pictures page, with its four sub-pages */
function getPicturesPage(tab: any, values: any) {
  const withValue = (page: any, value: string) => ({ ...page, getValue: () => value });
  const children = [
    withValue(getBannerPage(tab), values.banner),
    withValue(getArtPage(tab), values.art),
    getArtCardsPage(tab),
    getPlacePage(tab)
  ];
  const getChild = (pageId: string) => children.find((page) => page.id === pageId);
  return {
    id: 'pictures',
    title: 'Pictures',
    getValue: () => values.pictures,
    hasOwnRows: true,
    draw: (body, open) => {
      drawHint(body, HINT);
      const look = drawBox(body);
      drawPageRow(look, getChild('banner'), open);
      const art = drawBox(body);
      drawPageRow(art, getChild('art'), open);
      drawFillRow(tab, art);
      drawPageRow(art, getChild('artcards'), open);
      drawPageRow(drawBox(body), getChild('place'), open);
    },
    children
  };
}

if (typeof module !== 'undefined') module.exports = { getPicturesPage };
