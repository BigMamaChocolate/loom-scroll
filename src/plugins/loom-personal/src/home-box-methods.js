// caps: notes-read, notes-write, local-model
// Loom Personal's Home box: park a thought (one <stamp>-park.md note in every mode; getDoors still holds the hub, the
// phone inbox and the Scratch page for older parks and the other routes),
// take it back, and ask the vault's notes a question. getHomeBoxMethods() returns methods that the plugin
// class takes on (Object.assign onto its prototype), so `this` is the plugin.
'use strict';
const { Platform } = require('obsidian');
const { addPhoneCapture, movePhoneCaptureToDone } = require('../../../bolts/src/phone-inbox/phone-inbox.ts');
const { createWaAsk } = require('../../../bolts/src/work-ask/work-ask.ts');
const { getWhPark, getWhUnpark } = require('../../../tapestry/src/home/home-model.ts');
const { getTextWithTopic } = require('../../../shuttle/src/home/topic-intake.ts');
const { makePageInboxDoor } = require('./scratch-page-door.js');
const { getParkDoorOf } = require('./no-ask-wiring.js');
const { isParkName } = require('../../../bolts/src/atomic-filer/park-note-tags.ts');

// The Home box's hub door: the phone's _phone-inbox\ on a phone, null on a PC (the vault's Scratch folder takes it).
function getHubDoor(plugin) {
  const app = plugin.app;
  // A phone has no Node fs and no hub folder: its parks land in the vault's _phone-inbox\, which the PC drains.
  if (Platform.isMobile) {
    const adapter = app.vault.adapter;
    return {
      add: async (text) => (await addPhoneCapture(adapter, text)).path,
      remove: (file) => movePhoneCaptureToDone(adapter, file)
    };
  }
  return null;
}

/**
 * The #tag line of a parked note gets one more topic. A note in Scratch is rewritten in place; a note already sent to
 * Tucker's hub is taken back and sent again (the hub says false when Tucker already picked it up: null comes back and
 * nothing changes). Answers the parked record with its new id and body.
 * @param {any} doors @param {any} parked @param {string} topic
 */
async function addTopicToPark(doors, parked, topic) {
  const was = parked.body || parked.text;
  const body = getTextWithTopic(was, topic);
  if (body === was) return parked;
  if (parked.where === 'inbox') {
    const newWords = await doors.inbox.replace(parked.id, body); // (the Scratch page answers with the new words)
    return { ...parked, id: newWords || parked.id, body };
  }
  if (!(await doors.hub.remove(parked.id))) return null;
  return { ...parked, id: await doors.hub.add(body), body };
}

/** @returns {object} the doors for one parked record: a park note (every AI mode) has its own door, an older thought
 * on the Scratch page or in Tucker's hub keeps the plugin's own */
function getDoorsFor(plugin, parked) {
  const isNote = parked.where === 'inbox' && isParkName(String(parked.id).split('/').pop());
  return isNote ? { hub: null, inbox: getParkDoorOf(plugin) } : plugin.getDoors();
}

/** @returns {object} the Home box methods, for Object.assign onto the plugin class */
function getHomeBoxMethods() {
  return {
    // Capture bridge: Tucker's hub inbox when the hub folder exists, else the Scratch page (S13): the text becomes a
    // stamped thought (source "home box"), no note is made in Scratch\. The door is in scratch-page-door.js.
    /** @this {any} the plugin */
    getDoors() {
      return { hub: getHubDoor(this), inbox: makePageInboxDoor(this) };
    },

    // The Home box: park writes the text AT ONCE (no model wait, no window). Suggested topics come afterwards as chips
    // (plugin.suggestParkTopics, shown by Home); a tapped chip comes back here (addParkTopic) and writes its #tag line
    // into that parked note. Ignoring the chips costs nothing.

    /** @this {any} the plugin */
    async park(text) {
      return getWhPark(String(text || '').trim(), { hub: null, inbox: getParkDoorOf(this) });
    },

    // A tapped topic chip: that parked note gets the topic on its #tag line (addTopicToPark).
    /** @this {any} the plugin */
    addParkTopic(parked, topic) {
      return addTopicToPark(getDoorsFor(this, parked), parked, topic);
    },

    /** @this {any} the plugin */
    unpark(parked) {
      return getWhUnpark(parked, getDoorsFor(this, parked));
    },

    // The kit's createAsk over this vault's notes. Notes are found by meaning (embeddings, Ollama) when that works,
    // else by the question's words (a phone, or a cloud AI with no Ollama).
    /** @this {any} the plugin */
    getAsker() {
      if (!this.askFeature) {
        const app = this.app,
          ollama = this.ollama;
        this.askFeature = createWaAsk({
          files: () =>
            app.vault.getMarkdownFiles().map((file) => ({
              path: file.path,
              basename: file.basename,
              mtime: file.stat ? file.stat.mtime : 0
            })),
          read: (path) => {
            const file = app.vault.getAbstractFileByPath(path);
            return file ? app.vault.cachedRead(file) : '';
          },
          embed: (texts) => ollama.embed(texts),
          chat: (request) => ollama.chatJson(request)
        });
      }
      return this.askFeature;
    },

    /** @this {any} the plugin */
    askNotes(question, options) {
      return this.getAsker().run(question, options);
    }
  };
}

module.exports = { getHomeBoxMethods };
