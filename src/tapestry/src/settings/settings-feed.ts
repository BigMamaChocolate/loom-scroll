// caps: none
// Tapestry (view): Work Assistant settings: saving the art setting and counting the Art folder's pictures.
// (The Art folder pages are art-pages.ts, the Cards page is settings-cards.ts.)
const { getWhCleanArt } = require('../../../shuttle/src/look/look.ts');
const { getArtCountLine } = require('./settings-art-count.ts');

class WorkSettingsFeed {
  [member: string]: any;

  // saves the art setting with a change put over what it was
  saveArtPatch(art, patch) {
    return this.save({ art: getWhCleanArt(Object.assign({}, art, patch)) });
  }

  // The count line of a folder as typed (an empty one is the default folder, as the settings clean it).
  getArtCount(folder: string): string {
    return getArtCountLine(this.getArtImageCount(folder));
  }

  // How many pictures a folder as typed holds (0 with no plugin to ask).
  getArtImageCount(folder: string): number {
    const list =
      this.plugin && this.plugin.artImagesIn ? this.plugin.artImagesIn(getWhCleanArt({ folder }).folder) : [];
    return list.length;
  }
}

if (typeof module !== 'undefined') module.exports = { WorkSettingsFeed };
