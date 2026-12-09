// caps: notes-read
// Tapestry (view): the Fix a badly cut picture page of the Personal settings (it was Picture placement): small
// thumbnails of the pictures that can be placed (the art folder, the own banner and clock pictures, any already
// placed), a click opens the placement editor; one solid button picks another image. The tab does the placing
// (getPlacementPaths, openPlacementEditor in settings-placement.ts).
// Tested in Node: tapestry/test/settings/place-page.test.js.
const { showPicture } = require('../home/home-picture-wait.ts');
const { WhImagePicker } = require('./image-picker.ts');
const { drawHint, drawButtons } = require('./page-controls.ts');

const HINT = 'Pick a picture, then mark the part to keep.';

function drawThumbnails(tab: any, body: any): void {
  const settings = tab.plugin.settings;
  const grid = body.createDiv({
    cls: 'wh-set-places',
    attr: { role: 'group', 'aria-label': 'Fix a badly cut picture' }
  });
  const placed = settings.picturePlacement || {};
  for (const path of tab.getPlacementPaths()) {
    const hasPlacement = Object.prototype.hasOwnProperty.call(placed, path);
    const url = tab.plugin.imageUrl(path);
    const thumb = grid.createEl('button', {
      cls: 'wh-set-place' + (hasPlacement ? ' has-placement' : ''),
      attr: {
        type: 'button',
        title: path + (hasPlacement ? ' (placed by you)' : ''),
        'aria-label': path + (hasPlacement ? ', placed by you' : ''),
        'data-k': 'place-' + path
      }
    });
    if (url) {
      const preview = thumb.createEl('img', { cls: 'wh-set-place-img', attr: { alt: '', loading: 'lazy' } });
      showPicture(preview, url, { owner: tab, shouldListen: true });
    }
    if (hasPlacement) thumb.createSpan({ cls: 'wh-set-place-mark', attr: { 'aria-hidden': 'true' } });
    thumb.addEventListener('click', () => tab.openPlacementEditor(path));
  }
}

/** @returns the Fix a badly cut picture page */
function getPlacePage(tab: any) {
  return {
    id: 'place',
    title: 'Fix a badly cut picture',
    draw: (body) => {
      drawHint(body, HINT);
      drawThumbnails(tab, body);
      drawButtons(body, [
        {
          label: 'Choose a picture',
          isSolid: true,
          key: 'place-choose',
          onClick: () => new WhImagePicker(tab.app, (file) => tab.openPlacementEditor(file.path)).open()
        }
      ]);
    }
  };
}

if (typeof module !== 'undefined') module.exports = { getPlacePage };
