// caps: none
// Tapestry (view): the Banner image page of the Personal settings, as the approved mock. Banner image is one box of
// rows (a tick on the chosen one); Your own image adds a button that picks any image in the vault. It saves img and
// ownImage.
// Tested in Node: tapestry/test/settings/banner-pages.test.js.
const { WH_IMAGES } = require('../../../shuttle/src/look/look.ts');
const { WhImagePicker } = require('./image-picker.ts');
const { drawHint, drawBox, drawButtons } = require('./page-controls.ts');

const TICK = '✓';
const OWN_HINT = 'Pick any image in this vault. It stays where it is; Home only points to it.';

function drawBannerRows(tab: any, body: any): void {
  const settings = tab.plugin.settings;
  const box = drawBox(body);
  for (const image of WH_IMAGES) {
    const isChosen = settings.img === image.id;
    const row = box.createEl('button', {
      cls: 'wh-pg-row',
      attr: { type: 'button', 'aria-pressed': isChosen ? 'true' : 'false', 'data-k': 'img-' + image.id }
    });
    row.createSpan({ cls: 'wh-pg-name', text: image.name });
    row.createSpan({ cls: 'wh-pg-value', text: isChosen ? TICK : '' });
    row.addEventListener('click', () => tab.save({ img: image.id }));
  }
}

function drawOwnImage(tab: any, body: any): void {
  const settings = tab.plugin.settings;
  drawHint(body, settings.ownImage || OWN_HINT);
  drawButtons(body, [
    {
      label: 'Choose an image',
      isSolid: true,
      key: 'own-choose',
      onClick: () => new WhImagePicker(tab.app, (file) => tab.save({ ownImage: file.path, img: 'own' })).open()
    }
  ]);
}

/** @returns the Banner image page */
function getBannerPage(tab: any) {
  return {
    id: 'banner',
    title: 'Banner image',
    draw: (body) => {
      drawBannerRows(tab, body);
      if (tab.plugin.settings.img === 'own') drawOwnImage(tab, body);
    }
  };
}

if (typeof module !== 'undefined') module.exports = { getBannerPage };
