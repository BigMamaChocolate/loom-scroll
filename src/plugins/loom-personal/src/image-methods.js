// caps: notes-read
// Loom Personal's picture lookups for Home: a note's cover, an image a note embeds, the art folder's images, and a
// vault file as a url the page can show. getImageMethods() returns methods that the plugin class takes on
// (Object.assign onto its prototype), so `this` is the plugin.
'use strict';
const { getWhIsImagePath } = require('../../../tapestry/src/art/images.ts');
const { getBoardArtMethods } = require('./board-art-methods.js');
const { getVaultPath } = require('../../../shuttle/src/home/vault-path.ts');
const { getWhCoverLink, getWhArtList } = require('../../../bolts/src/work-plugin-rules/work-plugin-rules.ts');

const REMOTE_PICTURE = /^(?:https:\/\/|data:image\/)/;

/** @returns {object} the picture methods, for Object.assign onto the plugin class */
function getImageMethods() {
  return {
    ...getBoardArtMethods(), // (the Pinterest boards' check: board-art-methods.js)
    // A note's cover: property ("[[atlas.svg]]", "![[atlas.png|300]]" or a plain path) as a file; null when none.

    /** @this {any} the plugin */
    coverFile(note) {
      const link = getWhCoverLink(note.fm && note.fm.cover);
      if (!link) return null;
      const file =
        this.app.metadataCache.getFirstLinkpathDest(link, note.path) ||
        this.app.vault.getAbstractFileByPath(getVaultPath(link));
      return file && file.extension ? file : null;
    },

    /** @this {any} the plugin */
    coverUrl(note) {
      const file = this.coverFile(note);
      return file ? this.app.vault.getResourcePath(file) : null;
    },

    // An image a note embeds ("x.png", as written in the note) as the vault path it points to; null when it is not in
    // the vault.
    /** @this {any} the plugin */
    resolveImage(link, from) {
      if (!link) return null;
      const file =
        this.app.metadataCache.getFirstLinkpathDest(link, from) ||
        this.app.vault.getAbstractFileByPath(getVaultPath(link));
      return file && file.extension ? file.path : null;
    },

    // The art folder's images (settings > Your feed > Pictures), [{ path, label }]; none while no folder is set.

    /** @this {any} the plugin */
    artImages() {
      const folder = (this.settings.art && this.settings.art.folder) || '';
      return getWhArtList(this.app.vault.getFiles(), folder, getWhIsImagePath);
    },

    // The images of any folder, the same way (the Art folder setting counts them as the folder is typed).

    /** @this {any} the plugin */
    artImagesIn(folder) {
      return getWhArtList(this.app.vault.getFiles(), folder, getWhIsImagePath);
    },

    // The vault file a path points to, as a url the page can show; null when it is not there.

    /** @this {any} the plugin */
    imageUrl(path) {
      // (a board's picture: its own address, nothing in the vault)
      if (REMOTE_PICTURE.test(String(path || ''))) return path;
      const file = path && this.app.vault.getAbstractFileByPath ? this.app.vault.getAbstractFileByPath(path) : null;
      return file ? this.app.vault.getResourcePath(file) : null;
    }
  };
}

module.exports = { getImageMethods };
