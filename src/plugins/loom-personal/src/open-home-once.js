// caps: none
'use strict';
// Loom Personal: Home opens by itself once, on the first load of a fresh vault (a one-time exception to "nothing
// opens on startup"). It uses the answer first-run-wiring gave on this load (plugin.firstRunStarted), so a later load
// or a vault that had Loom never opens it, and no new saved key exists. Called once per load from onLayoutReady, it
// opens a tab in Obsidian's own workspace only: no notice, no popup, no other window.

/** @param {any} plugin has firstRunStarted (set on the load that started the first run) and openHome()
 * @returns {Promise<boolean>} true when this call opened Home */
async function openHomeOnFirstRun(plugin) {
  if (!plugin.firstRunStarted) return false;
  try {
    await plugin.openHome();
    return true;
  } catch (error) {
    console.error('Loom Personal: could not open Home on the first run', error);
    return false;
  }
}

/** @param {any} plugin the plugin (has home and openHome)
 * @returns {Promise<void>} Home's start, then the first-run open; a failure is logged, never thrown */
async function startHomeThenOpenOnce(plugin) {
  try {
    await plugin.home.start();
    await openHomeOnFirstRun(plugin);
  } catch (error) {
    console.error('Home: could not start', error);
  }
}

module.exports = { openHomeOnFirstRun, startHomeThenOpenOnce };
