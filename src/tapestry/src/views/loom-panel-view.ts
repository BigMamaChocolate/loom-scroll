// caps: none
// Tapestry (view): the Loom panel, a right-sidebar list of the plugin's commands in groups; one click runs one.
// Look 2's type, 28 px cards, dot and palette (loom-panel.css); rows and their waiting dots come from
// plugin.getLoomPanelData.
const { ItemView } = require('obsidian');
const { startTimeout } = require('../pieces/owned-timers.ts');
const { getLoomPanelGroups, getLoomPanelMenu } = require('../../../shuttle/src/view-models/loom-panel-rows.ts');
const { getWhPaletteVars, getWhPaletteFor } = require('../../../shuttle/src/look/look.ts');
const { getWhObsidianDark } = require('../settings/settings-helpers.ts');
const { drawOverflowDots } = require('../home/home-overflow-dots-icon.ts');

const VIEW_LOOM_PANEL = 'loom-personal-panel';
const REFRESH_MS = 4000; // the counts are looked at this often; the page is drawn again only when a row differs
const AFTER_CLICK_MS = 1500; // a command that was just run has had time to change a count

class LoomPanelView extends ItemView {
  [member: string]: any;

  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.drawn = '';
    this.expanded = new Set(); // group names whose "See all" is open: kept when the page is drawn again
    this.menuOpen = false;
  }
  getViewType() {
    return VIEW_LOOM_PANEL;
  }
  getDisplayText() {
    return 'Loom';
  }
  getIcon() {
    return 'layout-list';
  }

  async onOpen() {
    this.contentEl.empty();
    this.contentEl.addClass('wh-lpn-host');
    this.root = this.contentEl.createDiv({ cls: 'wh-lpn' });
    this.drawn = '';
    this.draw();
    // the panel's own window decides (a pop-out has its own document); back in view it draws at once
    const ownDoc = this.getOwnDocument();
    this.registerInterval(
      window.setInterval(() => {
        if (!this.getOwnDocument().hidden) this.draw(); // a hidden window has no page to keep right
      }, REFRESH_MS)
    );
    this.registerDomEvent(ownDoc, 'visibilitychange', () => {
      if (!ownDoc.hidden) this.draw();
    });
  }

  getOwnDocument() {
    const holder = this.containerEl;
    return (holder && (holder.doc || holder.ownerDocument)) || document;
  }

  async onClose() {
    this.root = null;
  }

  // The palette from settings (settings > Look), as on Home.
  applyLook() {
    const settings = this.plugin.settings || {};
    const vars = getWhPaletteVars(getWhPaletteFor(settings, getWhObsidianDark()));
    for (const k of Object.keys(vars)) this.root.style.setProperty(k, vars[k]);
  }

  // A Look change while the panel is open: the colours follow at once (a closed panel has no root and is left alone).
  applyLookIfOpen() {
    if (this.root) this.applyLook();
  }

  // Draws the groups; nothing changes on screen when the rows (and the theme) are the same as last time.
  draw() {
    if (!this.root) return;
    const { commands, counts, isPhone } = this.plugin.getLoomPanelData();
    const groups = getLoomPanelGroups(commands, counts, isPhone);
    const menu = getLoomPanelMenu(commands, counts, isPhone);
    const key = JSON.stringify([groups, menu, getWhObsidianDark()]);
    if (key === this.drawn) return;
    this.drawn = key;
    this.applyLook();
    this.root.empty();
    this.root.createDiv({ cls: 'wh-lpn-logo', text: 'Loom' });
    for (const group of groups) this.drawGroup(group);
    if (menu.length) this.drawMenu(menu);
  }

  // A command row: one click runs the command. The panel is drawn again soon after, so a dot that went away goes.
  drawRow(parent, row, { cls = 'wh-lpn-row', onRun = () => {} } = {}) {
    const button = parent.createEl('button', { cls, attr: { 'data-command': row.id } });
    button.createSpan({ cls: 'wh-lpn-name', text: row.name });
    if (row.hasDot) button.createSpan({ cls: 'wh-lpn-dot', attr: { 'aria-label': 'Something is waiting' } });
    button.addEventListener('click', () => {
      onRun();
      this.plugin.runPanelCommand(row.id);
      startTimeout(this, () => this.draw(), AFTER_CLICK_MS);
    });
    return button;
  }

  // A group: its name on the ground (Home's row label), then a card of three rows and "See all" for the rest.
  drawGroup(group) {
    this.root.createDiv({ cls: 'wh-lpn-label', text: group.title });
    const card = this.root.createDiv({ cls: 'wh-lpn-card' });
    for (const row of group.rows) this.drawRow(card, row);
    if (!group.rest.length) return;
    const extra = group.rest.map((row) => this.drawRow(card, row));
    const more = card.createEl('button', { cls: 'wh-lpn-row wh-lpn-more' });
    const show = (isOpen) => {
      for (const button of extra) button.hidden = !isOpen;
      more.setText(isOpen ? 'Show fewer' : 'See all');
    };
    show(this.expanded.has(group.title));
    more.addEventListener('click', () => {
      const isOpen = !this.expanded.has(group.title);
      if (isOpen) this.expanded.add(group.title);
      else this.expanded.delete(group.title);
      show(isOpen);
    });
  }

  // The foot: a round "…" and its list (Undo commands, Self-test) opening upward; a command that runs closes it.
  drawMenu(rows) {
    const foot = this.root.createDiv({ cls: 'wh-lpn-foot' });
    const list = foot.createDiv({ cls: 'wh-lpn-menu' });
    const dots = foot.createEl('button', { cls: 'wh-lpn-dots', attr: { 'aria-label': 'More commands' } });
    drawOverflowDots(dots);
    const show = (isOpen) => {
      this.menuOpen = isOpen;
      list.hidden = !isOpen;
    };
    for (const row of rows) this.drawRow(list, row, { cls: 'wh-lpn-item', onRun: () => show(false) });
    show(this.menuOpen);
    dots.addEventListener('click', () => show(!this.menuOpen));
  }
}

if (typeof module !== 'undefined') module.exports = { LoomPanelView, VIEW_LOOM_PANEL };
