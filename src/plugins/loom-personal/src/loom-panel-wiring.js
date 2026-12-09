// caps: none
// Loom Personal: the right-sidebar Loom panel's wiring. Every command the plugin registers is recorded in one table
// (the panel's rows come from it, so a new command shows up by itself); the waiting counts come from the services.
// Run: node dev/loom/plugins/loom-personal/test/loom-panel-wiring.test.js
const { LoomPanelView, VIEW_LOOM_PANEL } = require('../../../tapestry/src/views/loom-panel-view.ts');
const { openPanelLeaf } = require('../../../tapestry/src/views/panel-leaf.ts');

const PANEL_NAME = 'Open Loom panel';

/** Wraps plugin.addCommand so each command is also written to plugin.commandTable ({ id, name, isDesktopOnly }).
 * Call it before the first addCommand. @param {any} plugin */
function recordCommands(plugin) {
  const table = [];
  const add = plugin.addCommand.bind(plugin);
  Object.assign(plugin, {
    commandTable: table,
    addCommand: (command) => {
      table.push({ id: command.id, name: command.name, isDesktopOnly: !!command.isDesktopOnly });
      return add(command);
    }
  });
}

/** What waits, by command id: new and old likes and the screenshots the job last
 * counted. @param {any} plugin */
function getWaitingCounts(plugin) {
  const likes = plugin.youtube && plugin.youtube.countWaiting;
  return {
    'review-new-likes': likes ? likes('new') : 0,
    'import-old-likes': likes ? likes('old') : 0,
    'bring-in-screenshots': plugin.shotsWaiting || 0
  };
}

/** Makes sure one Loom panel leaf sits in the right sidebar (a saved one comes back on reload, so none is made then),
 * without revealing or focusing it: on a PC it is one of the right tabs, on a phone a swipe from the right shows it.
 * @param {any} workspace */
async function ensurePanelLeaf(workspace) {
  if (workspace.getLeavesOfType(VIEW_LOOM_PANEL).length) return;
  const leaf = workspace.getRightLeaf(false);
  if (leaf) await leaf.setViewState({ type: VIEW_LOOM_PANEL, active: false });
}

/** The panel's view and "Open Loom panel" (no ribbon icon: the left ribbon keeps only Open Home); ensurePanelLeaf
 * keeps the panel in the right sidebar and the command reveals it.
 * @param {any} plugin */
function registerLoomPanel(plugin) {
  const open = () => openPanelLeaf(plugin.app.workspace, VIEW_LOOM_PANEL, false);
  Object.assign(plugin, {
    getLoomPanelData: () => ({
      commands: plugin.commandTable,
      counts: getWaitingCounts(plugin),
      isPhone: !!plugin.isPhone
    }),
    runPanelCommand: (commandId) => plugin.app.commands.executeCommandById(plugin.manifest.id + ':' + commandId)
  });
  plugin.registerView(VIEW_LOOM_PANEL, (leaf) => new LoomPanelView(leaf, plugin));
  plugin.app.workspace.onLayoutReady(() => ensurePanelLeaf(plugin.app.workspace));
  plugin.addCommand({ id: 'open-loom-panel', name: PANEL_NAME, callback: open });
}

if (typeof module !== 'undefined') module.exports = { recordCommands, getWaitingCounts, registerLoomPanel };
