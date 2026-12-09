// caps: none
// Tapestry (view): Settings > Your feed > Tags (Personal build): one row per tag with a drag handle, the tag's name as
// the card header shows it, and where it shows: Everywhere, Look back only or Muted. The order of the rows is the
// priority: a note's first tag in this order is the name on its card (shuttle/src/home/tag-accounts.ts).
// Rows move by pointer on the handle (it follows the finger, the rows it passes slide aside, it settles on drop) and by
// ArrowUp / ArrowDown on the focused handle. The table is saved in place (no redraw of the tab, so the scroll, the
// keyboard focus and the motions are kept) and an open Home is told (on a phone when the settings close, since the
// settings cover Home). A build with no tag wire (Work) draws nothing.
// Tested in Node: tapestry/test/settings/settings-feed-tags.test.js.
const { getTagTable, getCleanTagAccounts } = require('../../../shuttle/src/home/tag-accounts.ts');
const { startRowDrag, stepRow, GRIP_ICON } = require('./row-drag.ts');
const { isPhoneDevice } = require('../home/home-constants.ts');

const INTRO =
  'A note’s first tag in this order is the name on its card. Drag a tag up or down to change the order. A tag can ' +
  'show everywhere, only in Look back, or be muted.';
const EMPTY_LINE = 'No tags in your notes yet.';
const CHOICES = [
  { id: 'all', label: 'Everywhere' },
  { id: 'back', label: 'Look back only' },
  { id: 'muted', label: 'Muted' }
];
const HOME_CHANNELS = ['feed', 'tide'];
class WorkSettingsFeedTags {
  [member: string]: any;

  // The Tags section, under the feed list. Nothing is drawn when the plugin has no tag wire.
  drawTagsTable(main) {
    const home = this.plugin && this.plugin.home;
    if (!home || typeof home.seenTags !== 'function') return;
    const rows = getTagTable(this.plugin.settings.tagAccounts, home.seenTags());
    const section = main.createDiv({ cls: 'wh-set-tags' });
    section.createDiv({ cls: 'wh-set-row-title', text: 'Tags' });
    section.createDiv({ cls: 'wh-set-row-note', text: INTRO });
    if (!rows.length) {
      section.createDiv({ cls: 'wh-set-row-note', text: EMPTY_LINE });
      return;
    }
    this.tagShow = { ...getCleanTagAccounts(this.plugin.settings.tagAccounts).show };
    const list = section.createEl('ul', {
      cls: 'wh-set-list wh-set-taglist',
      attr: { 'aria-label': 'Tags, the first has priority' }
    });
    for (const row of rows) this.drawTagRow(list, row);
  }

  drawTagRow(list, row) {
    const item = list.createEl('li', {
      cls: 'wh-set-tagli' + (row.show === 'muted' ? ' is-muted' : ''),
      attr: { 'data-tag': row.tag }
    });
    const grip = item.createEl('button', {
      cls: 'wh-set-grip',
      attr: { type: 'button', 'aria-label': 'Move ' + row.name, 'data-k': 'tag-grip-' + row.tag }
    });
    grip.innerHTML = GRIP_ICON;
    grip.addEventListener('pointerdown', (event) => this.startTagDrag({ event, list, item }));
    grip.addEventListener('keydown', (event) => this.stepTag({ event, list, item }));
    const who = item.createDiv({ cls: 'wh-set-tagname' });
    who.createSpan({ cls: 'wh-set-tagname-title', text: row.name });
    if (row.name.toLowerCase() !== row.tag) who.createSpan({ cls: 'wh-set-tagname-raw', text: '#' + row.tag });
    this.drawTagChoices({ item, list, row });
  }

  // "Where it shows": three choices, one on.
  drawTagChoices({ item, list, row }) {
    const group = item.createDiv({
      cls: 'wh-set-seg wh-set-tagseg',
      attr: { role: 'radiogroup', 'aria-label': 'Where ' + row.name + ' shows' }
    });
    for (const choice of CHOICES) {
      const isOn = choice.id === row.show;
      const button = group.createEl('button', {
        cls: 'wh-set-seg-b' + (isOn ? ' is-on' : ''),
        text: choice.label,
        attr: {
          type: 'button',
          role: 'radio',
          'aria-checked': isOn ? 'true' : 'false',
          'data-k': 'tag-' + choice.id + '-' + row.tag,
          'data-show': choice.id
        }
      });
      button.addEventListener('click', () => this.chooseTagShow({ item, list, tag: row.tag, show: choice.id }));
    }
  }

  chooseTagShow({ item, list, tag, show }) {
    if (show === 'all') delete this.tagShow[tag];
    else this.tagShow[tag] = show;
    for (const button of Array.from<any>(item.querySelectorAll('[data-show]'))) {
      const isOn = button.getAttribute('data-show') === show;
      button.classList.toggle('is-on', isOn);
      button.setAttribute('aria-checked', isOn ? 'true' : 'false');
    }
    item.classList.toggle('is-muted', show === 'muted');
    return this.saveTags(list);
  }

  // ArrowUp / ArrowDown on the focused handle and the pointer drag: the one drag of the settings lists (row-drag.ts).
  stepTag({ event, list, item }) {
    stepRow({ event, list, item, gripSelector: '.wh-set-grip', onChange: (each) => this.saveTags(each) });
  }

  startTagDrag({ event, list, item }) {
    startRowDrag({ event, list, item, onChange: (each) => this.saveTags(each) });
  }

  // The table as the rows stand and the choices made, saved at once; a Home that is open follows.
  saveTags(list) {
    const order = Array.from<any>(list.children).map((row) => row.getAttribute('data-tag'));
    Object.assign(this.plugin.settings, { tagAccounts: getCleanTagAccounts({ order, show: this.tagShow }) });
    const saved = this.plugin.saveSettings();
    if (isPhoneDevice()) this.tagHomeDirty = true;
    else this.pushTagsToHome();
    return saved;
  }

  // Home redraws its cards with the new names, order and muting: every card on it is asked again.
  pushTagsToHome() {
    const channels = this.plugin.home && this.plugin.home.channels;
    if (!channels || typeof channels.refresh !== 'function') return;
    const paths: string[] = [];
    for (const channel of HOME_CHANNELS)
      for (const card of channels.get(channel) || []) paths.push(...(card.paths || []));
    channels.refresh(paths);
  }

  // The settings close (Obsidian calls this): on a phone Home was covered until now, so it is told now and its muted
  // cards fold away in front of the reader.
  hide() {
    if (!this.tagHomeDirty) return;
    this.tagHomeDirty = false;
    this.pushTagsToHome();
  }
}

if (typeof module !== 'undefined') module.exports = { WorkSettingsFeedTags };
