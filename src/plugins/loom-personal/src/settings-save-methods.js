// caps: notes-write
'use strict';
// Loom Personal's saveSettings: it writes the settings, and draws every open Home again only when a setting Home
// shows has changed since the last save. A plain save (filing folders, the topic list, the Home topic pick, a stamp)
// draws nothing; a look change (palette, pictures, card order, card pictures, labels, parts) draws once. A full draw
// costs 125-280 ms, and this used to run on every save of every setting.
//   NOT_ABOUT_HOME: the settings Home's look and feed never read (the settings table flags them, plus three keys named
//     by hand: scratchRestOn, kept, v; any other setting, a new one too, counts as shown, so Home is never left stale).
//   getSettingsSaveMethods() -> { saveSettings }, for Object.assign onto the plugin class (device-methods.js hands it
//     over with loadData / saveData, which it sits beside). The plugin class's own older saveSettings is replaced.
//   The first save of a session has nothing to compare with and draws once.
// Run: node dev/loom/plugins/loom-personal/test/settings-save-methods.test.js

// the rows flagged isShownOnHome: false in the table (each says why there), and the keys that are not table rows
const { WH_NOT_ABOUT_HOME_KEYS } = require('../../../shuttle/src/look/look-settings.ts');
/** Settings that Home's look (applyLook) and feed (drawFeed) do not read. */
const NOT_ABOUT_HOME = [
  ...WH_NOT_ABOUT_HOME_KEYS,
  'scratchRestOn', // the day the 14-day rest last ran (not a table row)
  'kept', // unknown keys kept for a newer build
  'v' // the settings version
];

/** @param {Record<string, any>} settings @returns {string} the settings Home shows, as one comparable text */
function getHomeSettingsText(settings) {
  const shown = {};
  for (const key of Object.keys(settings || {})) if (!NOT_ABOUT_HOME.includes(key)) shown[key] = settings[key];
  return JSON.stringify(shown);
}

/** @returns {object} saveSettings, for Object.assign onto the plugin class */
function getSettingsSaveMethods() {
  const lastShown = new WeakMap(); // plugin -> the settings Home shows, as of its last save
  return {
    /** @this {any} the plugin: writes the settings; the open Homes are drawn once when what they show changed */
    async saveSettings() {
      await this.saveData(this.settings);
      if (this.tutorials) this.tutorials.onSettingsSaved(); // (a calendar or board saved may tick a tutorial's to-do)
      const shown = getHomeSettingsText(this.settings);
      const before = lastShown.get(this);
      lastShown.set(this, shown);
      if (shown !== before) this.applyLookAll();
    }
  };
}

module.exports = { NOT_ABOUT_HOME, getHomeSettingsText, getSettingsSaveMethods };
