// caps: none
// Tapestry (view): Loom Personal settings: the tab itself. It keeps which page is open and draws it with the
// list-and-pages frame; what each page holds comes from settings-pages.ts, and the sections themselves are the draw
// methods of the settings-* files mixed in below.
const { PluginSettingTab, Notice } = require('obsidian');
const { getWhPaletteFor, getWhPaletteVars } = require('../../../shuttle/src/look/look.ts');
const { WorkSettingsFeed } = require('./settings-feed.ts');
const { WorkSettingsFeedTags } = require('./settings-feed-tags.ts');
const { WorkSettingsCards } = require('./settings-cards.ts');
const { getWhObsidianDark, setVars } = require('./settings-helpers.ts');
const { drawListAndPages, refreshPage } = require('./list-and-pages.ts');
const { getValidStack, getOpened, getBack } = require('./page-stack.ts');
const { getSettingsPages } = require('./settings-pages.ts');
const { WorkSettingsLook } = require('./settings-look.ts');
const { WorkSettingsEngine } = require('./settings-engine.ts');
const { WorkSettingsPlacement } = require('./settings-placement.ts');
const { mixInMethods } = require('../home/home-mix-methods.ts');
const { holdScroll } = require('./settings-scroll-keep.ts');

const SAVE_FAILED_LINE = 'That change could not be saved. Try again.';

class WorkSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    this.stack = []; // the ids of the open pages below the first one
    this.isDrawn = false; // has a page been drawn into the tab (a save then redraws only its content)
  }

  display() {
    this.isDrawn = false; // (Obsidian may have emptied the tab since: draw it whole)
    this.render();
  }

  /** Saves the patch (drawn first). True when written; false when not (the one calm notice is shown here). */
  async save(patch) {
    Object.assign(this.plugin.settings, patch);
    this.render(); // draw first, so a quick second click works from the new state
    try {
      await this.plugin.saveSettings();
      return true;
    } catch (error) {
      console.error('Loom: settings save failed', error);
      new Notice(SAVE_FAILED_LINE); // (the page keeps the new value; one calm line, nothing thrown on)
      return false;
    }
  }

  openPage(pageId) {
    this.stack = getOpened(this.stack, pageId);
    this.showPage(null);
  }

  goBack() {
    const closedId = this.stack[this.stack.length - 1];
    this.stack = getBack(this.stack);
    this.showPage(closedId);
  }

  /** Sets the page the ids lead to (an id that leads nowhere stops the walk); Obsidian draws it when the tab opens. */
  showPath(pageIds) {
    this.stack = getValidStack(getSettingsPages(this), pageIds);
  }

  // a new page starts at its top, with no colour choices open; focus goes to its title (or, going back, to the row that
  // opened the page just left: found again after the redraw)
  showPage(closedId) {
    this.cardsOpenId = null;
    this.cardsFocusKey = null;
    this.isDrawn = false; // (a page opened or left is drawn whole)
    this.render();
    this.containerEl.scrollTop = 0;
    const root = this.containerEl,
      row = closedId && root.querySelector ? root.querySelector('[data-k="pg-row-' + closedId + '"]') : null,
      target = row || this.pageTitle;
    if (target) target.focus({ preventScroll: !row }); // (the title is at the top; a row may need to come into view)
  }

  render() {
    const root = this.containerEl,
      restoreScroll = holdScroll(root, { stop: document.body }); // (the page and every box around it keep their place)
    const active = document.activeElement,
      keep = active && root.contains(active) ? active.getAttribute('data-k') : null;
    root.addClass('wh-set');
    setVars(root, getWhPaletteVars(getWhPaletteFor(this.plugin.settings, getWhObsidianDark())));
    const pages = getSettingsPages(this);
    this.stack = getValidStack(pages, this.stack);
    const frame = {
      root: pages,
      stack: this.stack,
      onOpen: (pageId) => this.openPage(pageId),
      onBack: () => this.goBack()
    };
    // (the same page still open: only its content is drawn again; a page opened or closed is drawn whole)
    if (this.isDrawn && refreshPage(root, frame)) {
      this.pageTitle = root.querySelector ? root.querySelector('.wh-pg-title') : this.pageTitle;
    } else {
      root.empty();
      this.pageTitle = drawListAndPages(root, frame);
      this.isDrawn = true;
    }
    const count = keep ? root.querySelector('[data-k="' + keep + '"]') : null;
    if (count) count.focus({ preventScroll: true }); // (focus must not move the page; the place is put back next)
    restoreScroll(count); // (a tapped palette that ended off screen is shown again: the choices are still there)
  }

  switchBtn(parent, spec) {
    // (a line with a switch is marked: css reads it, no :has)
    if (parent.hasClass('wh-pg-line')) parent.addClass('wh-pg-has-switch');
    const element = parent.createEl('button', {
      cls: 'wh-set-switch' + (spec.isOn ? ' is-on' : ''),
      attr: {
        type: 'button',
        role: 'switch',
        'aria-checked': spec.isOn ? 'true' : 'false',
        'aria-label': spec.label,
        'data-k': spec.key
      }
    });
    element.createSpan({ cls: 'wh-set-knob' });
    element.addEventListener('click', spec.onClick);
    return element;
  }
}

mixInMethods(WorkSettingTab, [
  WorkSettingsLook,
  WorkSettingsPlacement,
  WorkSettingsEngine,
  WorkSettingsFeed,
  WorkSettingsCards,
  WorkSettingsFeedTags
]);

if (typeof module !== 'undefined') module.exports = { WorkSettingTab };
