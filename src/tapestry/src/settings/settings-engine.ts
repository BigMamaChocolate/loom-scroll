// caps: none
// Tapestry (view): the settings tab's one way to save an engine setting (Folder and start-up uses it): the patch is
// merged into the saved engine settings, cleaned, and saved.
// Tested in Node: tapestry/test/settings/settings-engine.test.js.
const { whCleanEngine } = require('../../../shuttle/src/look/look.ts');

class WorkSettingsEngine {
  [member: string]: any;

  saveEngineChange(patch) {
    const plugin = this.plugin;
    plugin.settings.engine = whCleanEngine(Object.assign({}, plugin.settings.engine, patch));
    return plugin.saveSettings();
  }
}

if (typeof module !== 'undefined') module.exports = { WorkSettingsEngine };
