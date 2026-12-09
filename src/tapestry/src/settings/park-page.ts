// caps: none
// Tapestry (view): the Park page of the settings: where the box's parked notes go (a folder) and the tag they
// carry. Two field rows in one box, drawn from the shared page controls. `tab` is the settings tab; the setting is
// `park` (shuttle/src/home/park-note.ts). Tested in Node: tapestry/test/settings/park-page.test.js.
const { getCleanPark } = require('../../../shuttle/src/home/park-note.ts');
const { drawHint, drawBox, drawFieldRow } = require('./page-controls.ts');

const HINT = 'Typing a thought in the box and choosing Park makes one note here.';

/** @returns the Park page; values.park is the words of its row on the first page */
function getParkPage(tab: any, values: { park: string }) {
  return {
    id: 'park',
    title: 'Park',
    getValue: () => values.park,
    draw: (body: any) => {
      const park = getCleanPark(tab.plugin.settings.park);
      drawHint(body, HINT);
      const box = drawBox(body);
      drawFieldRow(box, {
        label: 'Folder',
        value: park.folder,
        placeholder: 'Inbox',
        key: 'park-folder',
        onChange: (text: string) => tab.save({ park: getCleanPark({ ...park, folder: text }) })
      });
      drawFieldRow(box, {
        label: 'Tag',
        value: '#' + park.tag,
        placeholder: '#loop',
        key: 'park-tag',
        onChange: (text: string) => tab.save({ park: getCleanPark({ ...park, tag: text }) })
      });
    }
  };
}

if (typeof module !== 'undefined') module.exports = { getParkPage };
