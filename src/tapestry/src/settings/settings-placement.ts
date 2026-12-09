// caps: notes-read
// Tapestry (view): Work Assistant settings: what the Fix a badly cut picture page places (place-page.ts draws it): the
// art folder's pictures, the own banner and clock pictures and any picture already placed, and the placement editor.
const { PlacementEditor } = require('./placement-editor.ts');
const { getPlacementsWith, getPlacementsWithout } = require('../../../shuttle/src/look/picture-placement.ts');

class WorkSettingsPlacement {
  [member: string]: any;

  // the art folder's pictures, then the own banner image, then any other picture that has a placement; each once
  getPlacementPaths() {
    const settings = this.plugin.settings;
    const paths = this.plugin.artImages().map((item) => item.path);
    if (settings.img === 'own' && settings.ownImage) paths.push(settings.ownImage);
    paths.push(...Object.keys(settings.picturePlacement || {}));
    return [...new Set(paths)];
  }

  openPlacementEditor(path) {
    const url = this.plugin.imageUrl(path);
    if (!url) return;
    const getPlacements = () => this.plugin.settings.picturePlacement || {};
    const point = Object.prototype.hasOwnProperty.call(getPlacements(), path) ? getPlacements()[path] : null;
    new PlacementEditor(this.app, {
      path,
      url,
      point,
      onSave: (saved) => this.save({ picturePlacement: getPlacementsWith(getPlacements(), path, saved) }),
      onReset: () => this.save({ picturePlacement: getPlacementsWithout(getPlacements(), path) })
    }).open();
  }
}

if (typeof module !== 'undefined') module.exports = { WorkSettingsPlacement };
