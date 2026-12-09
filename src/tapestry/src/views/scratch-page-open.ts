// caps: none
// Tapestry (view): opens the Scratch page in a tab of its own (an open one is reused) with the cursor line focused.
// Makes no note. Loom-Pages (its command, ribbon button and link) and Loom Personal (its older Scratch commands) both
// open the page through this one function; the view itself is registered by Loom-Pages.
// Tested in Node: tapestry/test/views/scratch-page-open.test.js.
const { openPanelLeaf } = require('./panel-leaf.ts');
const { VIEW_SCRATCH_PAGE } = require('./scratch-page-view-type.ts');

/** @param plugin anything with an `app` (the plugin) @returns the leaf the page is in */
async function openScratchPage(plugin: any): Promise<any> {
  const leaf = await openPanelLeaf(plugin.app.workspace, VIEW_SCRATCH_PAGE, true);
  const view = leaf && leaf.view;
  if (!view) return leaf;
  view.wantsFocus = true; // (a page drawn later still puts the cursor in)
  if (view.cursorEl && typeof view.focusEnd === 'function') view.focusEnd(view.cursorEl);
  return leaf;
}

if (typeof module !== 'undefined') module.exports = { openScratchPage };
