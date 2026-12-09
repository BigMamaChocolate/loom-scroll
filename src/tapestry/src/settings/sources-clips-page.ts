// caps: none
// Tapestry (view): the Clippings folder page of the Sources pages, and its block on the Sources page. Split out of
// sources-pages.ts (S2); the words and the behaviour are the same. The page reads and writes the same saved field as
// before (clips).
// getClipsPage(tab, values) -> the Clippings sub-page; drawClipsBlock(tab, body) -> its block on the Sources page
// Tested in Node: tapestry/test/settings/sources-clips-page.test.js.
const { getCleanClips } = require('../../../shuttle/src/look/clips-settings.ts');
const { drawHint, drawBox, drawFieldRow } = require('./page-controls.ts');

const CLIPS_HINT = 'Notes saved with Obsidian Web Clipper land in this folder.';

/** The Clippings line and its Folder field (the page and the block on the Sources page are the same). */
function drawClipsBlock(tab: any, body: any): void {
  drawHint(body, CLIPS_HINT);
  drawFieldRow(drawBox(body), {
    label: 'Folder',
    value: getCleanClips(tab.plugin.settings.clips).folder,
    placeholder: 'Clippings',
    key: 'clips-folder',
    onChange: (text) => tab.save({ clips: getCleanClips({ folder: text }) })
  });
}

function getClipsPage(tab: any, values: any) {
  return {
    id: 'clips',
    title: 'Clippings folder',
    getValue: () => values.clips,
    draw: (body) => drawClipsBlock(tab, body)
  };
}

/** This source as one record: the Sources page loops over these (sources-pages.ts). */
const SOURCE_PAGE = {
  id: 'clips',
  isOn: (plugin: any) => !!plugin.hasClippings,
  getPage: getClipsPage,
  drawBlock: drawClipsBlock,
  getFacts: (plugin: any) => ({ hasClippings: !!plugin.hasClippings }),
  getRowValue: (facts: any): string => getCleanClips(facts.settings.clips).folder
};

if (typeof module !== 'undefined') module.exports = { getClipsPage, drawClipsBlock, SOURCE_PAGE };
