// caps: none
// Tapestry (view): finding and opening a panel's tab. General: any plugin's panel view type and class.

// Every open, drawn panel of this view type. There can be two: one at the side and one in a tab of its own.
function getPanelViews(workspace, viewType, ViewClass) {
  return workspace
    .getLeavesOfType(viewType)
    .map((leaf) => leaf.view)
    .filter((view) => view instanceof ViewClass);
}

// Opens the panel (at the side, or "in a tab of its own" in the main area, where an open one is reused rather than a
// second one made) and shows it. Returns its leaf.
async function openPanelLeaf(workspace, viewType, inTab) {
  const leaves = workspace.getLeavesOfType(viewType);
  const getInMain = (l) => typeof l.getRoot === 'function' && !!workspace.rootSplit && l.getRoot() === workspace.rootSplit;
  let leaf = inTab ? leaves.find(getInMain) : leaves.find((leave) => !getInMain(leave)) || leaves[0];
  if (!leaf) {
    leaf = (inTab ? null : workspace.getRightLeaf(false)) || workspace.getLeaf('tab');
    await leaf.setViewState({ type: viewType, active: true });
  }
  await workspace.revealLeaf(leaf);
  return leaf;
}

if (typeof module !== 'undefined') module.exports = { getPanelViews, openPanelLeaf };
