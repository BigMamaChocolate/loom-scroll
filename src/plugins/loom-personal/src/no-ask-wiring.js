// caps: notes-read, notes-write
'use strict';
// Loom Personal with the AI Off: Home's box is Find and Park only. This file holds the three small answers the shared
// Home code asks the plugin for (plugin.noAsk, plugin.boxWords, plugin.getDoors) and the Park door: one note in the
// Park folder (default Inbox) with the Park tag (default loop), made with the Vault API; no hub, no Scratch page. Both
// the flag and the words read the AI choice every time, so a changed choice applies the next time Home draws.
// Tested in Node: test/no-ask-wiring.test.js.
const { normalizePath } = require('obsidian');
const { getScratchStamp } = require('../../../bolts/src/scratch/scratch.js');
const { BOX_WORDS_ASK } = require('../../../tapestry/src/home/home-box-words-ask.ts');
const { BOX_WORDS_NO_ASK } = require('../../../tapestry/src/home/home-box-words-no-ask.ts');
const { getTagEditMethods } = require('./tag-edit-methods.js');
const { getCleanPark, getParkNoteText, getParkNotePath } = require('../../../shuttle/src/home/park-note.ts');
const { takeParkTags } = require('../../../bolts/src/atomic-filer/park-note-tags.ts');

/** @param {any} plugin @returns {{ add: Function, replace: Function, remove: Function }} the Park door: one note per
 * thought, and undo
 * (the note goes to Obsidian's trash, never hard-deleted) */
function getParkDoorOf(plugin) {
  return {
    async add(text) {
      const { vault } = plugin.app;
      const { folder, tag } = getCleanPark(plugin.settings && plugin.settings.park);
      const dir = normalizePath(folder);
      if (!vault.getAbstractFileByPath(dir)) await vault.createFolder(dir);
      const path = getParkNotePath(dir, getScratchStamp(new Date()), (taken) => !!vault.getAbstractFileByPath(taken));
      await vault.create(path, getParkNoteText(text, tag));
      return path;
    },
    /** a topic chip: the note's words and tag line again, the Park tag kept first */
    async replace(path, body) {
      const file = plugin.app.vault.getAbstractFileByPath(path);
      if (!file) throw new Error('That parked note is gone');
      const { tag } = getCleanPark(plugin.settings && plugin.settings.park);
      const { text, tags } = takeParkTags(body);
      const line = [tag, ...tags.filter((one) => one !== tag)].join(' #');
      await plugin.app.vault.process(file, () => getParkNoteText(text, line));
      return path;
    },
    async remove(path) {
      const { vault, fileManager } = plugin.app;
      const file = vault.getAbstractFileByPath(path);
      if (file) await fileManager.trashFile(file);
    }
  };
}

/** @returns {PropertyDescriptorMap} descriptors for plugin.noAsk (true while the AI choice is Off) and plugin.boxWords
 * (the words of Home's box that go with it), for Object.defineProperties on the plugin class */
function getNoAskProperties() {
  return {
    noAsk: {
      configurable: true,
      /** @this {any} the plugin */
      get() {
        return !!this.getAi().isOff();
      }
    },
    boxWords: {
      configurable: true,
      /** @this {any} the plugin */
      get() {
        return this.noAsk ? BOX_WORDS_NO_ASK : BOX_WORDS_ASK;
      }
    }
  };
}

/** @param {() => object} getBaseDoors the plugin's own getDoors
 * @returns {object} methods for the plugin: getDoors is the Park door alone while the AI is Off (no hub), else the
 * plugin's own */
function getNoAskMethods(getBaseDoors) {
  return {
    /** @this {any} the plugin */
    getDoors() {
      if (!this.noAsk) return getBaseDoors.call(this);
      return { hub: null, inbox: getParkDoorOf(this) };
    }
  };
}

/** @param {any} proto the plugin class's prototype: gets noAsk, boxWords and the Off-aware getDoors (its own getDoors
 * must already be on it) */
function applyNoAsk(proto) {
  if (typeof proto.getDoors !== 'function') throw new Error('applyNoAsk: the plugin class has no getDoors to wrap');
  Object.defineProperties(proto, getNoAskProperties());
  Object.assign(proto, getNoAskMethods(proto.getDoors), getTagEditMethods()); // (tagEdit: It's done, Later, Never)
}

module.exports = { getParkDoorOf, getNoAskProperties, getNoAskMethods, applyNoAsk };
