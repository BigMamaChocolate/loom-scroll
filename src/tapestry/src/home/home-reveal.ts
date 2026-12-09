// caps: none
// Tapestry (view): Work Home: the look from settings, the first-open hero and scrolling down to the feed.
import type { HomeFreedPartState } from './home-view-state';
const { getWhPaletteVars, getWhPaletteFor, getWhLum } = require('../../../shuttle/src/look/look.ts');
const { setPicturePosition } = require('../art/picture-position.ts');
const { showPicture } = require('./home-picture-wait.ts');
const { markHeroPicture } = require('./home-hero-marks.ts');
const { getWhObsidianDark } = require('../settings/settings-helpers.ts');

const DARK_GROUND_LUM = 0.3; // a palette ground under this luminance is a dark palette (look-colour.ts WH_DARK_LUM)

interface WorkHomeReveal extends HomeFreedPartState {}
class WorkHomeReveal {
  // The palette and the banner image from settings (settings > Look). Called on open, when a setting changes, and when
  // Obsidian's theme flips.
  applyLook() {
    if (!this.root) return;
    const settings = this.plugin.settings,
      palette = getWhPaletteFor(settings, getWhObsidianDark()),
      vars = getWhPaletteVars(palette);
    for (const element of [this.root, this.contentEl])
      for (const k of Object.keys(vars)) element.style.setProperty(k, vars[k]);
    this.markLook(); // (Look 2 follows Obsidian's light or dark with its own tokens)
    // The palette can be light while Obsidian is dark (a pinned light palette): the clock's haze and the light line art
    // hang off this class, which follows the palette; markLook's class above follows Obsidian's theme.
    this.root.toggleClass('wh-light-palette', getWhLum(palette.ground) >= DARK_GROUND_LUM);
    if (this.artLayer) this.paintHeroArt(this.artLayer, this.getWindowSettings(settings));
  }

  // The picture window always wears a picture: the one chosen in settings, else the first Art folder picture (the pool
  // the feed's picture cards draw from, home-feed.ts getCardArt); none there, none.
  getWindowSettings(settings) {
    if (settings.img === 'own' && settings.ownImage) return settings;
    const artPaths = this.plugin.artImages ? this.plugin.artImages().map((item) => item.path) : [],
      path = artPaths[0];
    return path ? Object.assign({}, settings, { img: 'own', ownImage: path }) : settings;
  }

  // The hero picture, in the picture window.
  paintHeroArt(layer, settings) {
    layer.empty();
    if (settings.img === 'own') {
      const url = this.plugin.imageUrl(settings.ownImage);
      if (url) this.drawOwnImage(layer, url, settings.ownImage);
    }
    markHeroPicture(layer);
  }

  // The user's own hero picture: it always covers the banner edge to edge (cropped, centred), never letterboxed.
  drawOwnImage(layer, url, path?) {
    const picture = layer.createEl('img', { cls: 'wh-own-img', attr: { alt: '' } });
    showPicture(picture, url, { owner: this, shouldListen: true });
    setPicturePosition(picture, path, this.plugin && this.plugin.settings);
  }

  // The vault's own name, in capitals, for the strip on the left of the hero.
  getVaultWord() {
    const value = this.app && this.app.vault;
    const name = value && typeof value.getName === 'function' ? String(value.getName() || '').trim() : '';
    return (name || 'Home').toUpperCase();
  }

  // The rows are drawn again once for every change of this tick (a view without the look rows draws at once).
  drawFeedSoon() {
    if (this.queueLookRedraw) this.queueLookRedraw();
    else this.drawFeed();
  }

  // Back at the top: the cards that were waiting join the feed now.
  joinWaiting() {
    // (a closed view has no page: onClose empties `rest`; a late scroll or queued frame finds nothing to do)
    if (!this.rest || !this.waiting.length || !this.pending || this.isOpeningPlaying?.()) return;
    this.data.feed = this.pending.feed;
    this.waiting = [];
    this.drawFeedSoon();
    this.drawWaiting();
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeReveal };
