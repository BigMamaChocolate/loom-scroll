// caps: none
// Tapestry (view): Work Assistant settings, the look helpers the Colours and Pictures pages use: picking a mode with a
// palette, finding the open Home (the Colours picture copies its hero), the drawn sketch of Home (only when no Home is
// open) and the build line. The pages themselves are colours-page.ts and pictures-page.ts.
const { getWhPaletteVars } = require('../../../shuttle/src/look/look.ts');
const { showPicture } = require('../home/home-picture-wait.ts');
const { setPicturePosition } = require('../art/picture-position.ts');
const { setVars, getWhObsidianDark } = require('./settings-helpers.ts');

class WorkSettingsLook {
  [member: string]: any;

  // read-only "Build <version> · <time>" from the plugin, so the phone shows which build it runs; '' when it has none
  getBuildText() {
    return typeof this.plugin.getBuildLine === 'function' ? this.plugin.getBuildLine() : '';
  }

  // Picking a palette (a tile in the Dark or the Light group) applies at once: when its mode differs from what Obsidian
  // is showing, it overrides Follow.
  chooseMode(mode, patch?) {
    const settings = this.plugin.settings,
      isSame = mode === (getWhObsidianDark() ? 'dark' : 'light');
    this.save(Object.assign({}, patch, settings.follow && isSame ? {} : { follow: false, base: mode }));
  }

  /** @returns the root of an open Home view (the first one), or null */
  getOpenHomeRoot() {
    let root = null;
    const workspace = this.app && this.app.workspace;
    if (!workspace || !workspace.iterateAllLeaves) return null;
    workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view;
      if (!root && view && view.root && view.lookParts) root = view.root;
    });
    return root;
  }

  // The first screen in small, drawn: hero on top, the four zones, a row of covers (only when no Home is open).
  drawLookSketch(side, pal) {
    const settings = this.plugin.settings;
    const element = side.createDiv({ cls: 'wh-pv', attr: { 'aria-label': 'Preview of Home' } });
    setVars(element, getWhPaletteVars(pal));
    const hero = element.createDiv({ cls: 'wh-pv-hero' });
    hero.createDiv({ cls: 'wh-pv-strip' });
    const ban = hero.createDiv({ cls: 'wh-pv-banner' });
    if (settings.img === 'own') {
      const url = this.plugin.imageUrl(settings.ownImage);
      if (url) {
        const own = ban.createEl('img', { cls: 'wh-pv-own', attr: { alt: '' } });
        showPicture(own, url, { owner: this, shouldListen: true });
        setPicturePosition(own, settings.ownImage, settings);
      } else ban.createDiv({ cls: 'wh-pv-own-slot', text: '[Your image]' });
    }
    const clock = ban.createDiv({ cls: 'wh-pv-clock' });
    clock.createSpan({ text: '09' });
    clock.createSpan({ cls: 'wh-pv-dim', text: '—14' });
    ban.createDiv({ cls: 'wh-pv-greet', text: 'Good morning' });
    ban.createDiv({ cls: 'wh-pv-box' }).createSpan({ text: 'Find' });
    const zones = element.createDiv({ cls: 'wh-pv-zones' });
    zones.createDiv({ cls: 'wh-pv-z wh-pv-z-now', text: 'Now' });
    const match = zones.createDiv({ cls: 'wh-pv-z wh-pv-z-meet' });
    match.createDiv({ text: 'Next event' });
    match.createDiv({ cls: 'wh-pv-serif', text: 'Design review' });
    zones.createDiv({ cls: 'wh-pv-z wh-pv-z-panel', text: 'Since you last looked' });
    zones.createDiv({ cls: 'wh-pv-z wh-pv-z-panel', text: 'Recent' });
    const shelf = element.createDiv({ cls: 'wh-pv-shelf' });
    for (const text of ['accent', 'paper', 'panel', 'second'])
      shelf.createDiv({ cls: 'wh-pv-cover wh-pv-cover-' + text });
  }
}

if (typeof module !== 'undefined') module.exports = { WorkSettingsLook };
