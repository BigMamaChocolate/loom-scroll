// caps: notes-read
// Tapestry (view): Work Assistant settings: the "Choose an image" picker over the vault's image files, as a grid of
// previews (hero banner, clock picture and picture placement all use it).
// Tested in Node: test/settings/image-picker.test.js.
const { Modal } = require('obsidian');
const { showPicture } = require('../home/home-picture-wait.ts');

const IMAGE_EXT = /^(png|jpe?g|webp|gif|svg|avif|bmp)$/i;
// the most previews drawn at once; the filter narrows a bigger vault (the images load as they scroll into view)
const SHOW_MAX = 120;

// "Choose an image…": click a preview. The setting stores its path; the file is never copied or moved.
class WhImagePicker extends Modal {
  [member: string]: any;

  constructor(app, onPick) {
    super(app);
    this.onPick = onPick;
  }

  getItems() {
    return this.app.vault
      .getFiles()
      .filter((item) => IMAGE_EXT.test(item.extension))
      .sort((left, right) => (left.path < right.path ? -1 : 1));
  }

  onOpen() {
    this.modalEl.addClass('wh-imgpick');
    this.titleEl.setText('Choose an image');
    const search = this.contentEl.createEl('input', {
      cls: 'wh-imgpick-search',
      attr: { type: 'search', placeholder: 'Filter by file name' }
    });
    this.gridEl = this.contentEl.createDiv({ cls: 'wh-imgpick-grid' });
    search.addEventListener('input', () => this.drawGrid(search.value));
    this.drawGrid('');
    search.focus();
  }

  drawGrid(query) {
    this.gridEl.empty();
    const text = String(query || '')
        .trim()
        .toLowerCase(),
      found = this.getItems().filter((item) => !text || item.path.toLowerCase().includes(text));
    for (const file of found.slice(0, SHOW_MAX)) {
      const tile = this.gridEl.createEl('button', {
        cls: 'wh-imgpick-tile',
        attr: { type: 'button', title: file.path, 'aria-label': file.name }
      });
      const preview = tile.createEl('img', { attr: { alt: '', loading: 'lazy' } });
      showPicture(preview, this.app.vault.getResourcePath(file), { owner: this, shouldListen: true });
      tile.addEventListener('click', () => {
        this.close();
        this.onPick(file);
      });
    }
    const addNote = (words) => this.gridEl.createDiv({ cls: 'wh-imgpick-note', text: words });
    if (found.length > SHOW_MAX) addNote(`Showing ${SHOW_MAX} of ${found.length}. Filter to narrow.`);
    if (!found.length) addNote('No images found in this vault.');
  }

  onClose() {
    this.contentEl.empty();
  }
}

if (typeof module !== 'undefined') module.exports = { WhImagePicker, SHOW_MAX };
