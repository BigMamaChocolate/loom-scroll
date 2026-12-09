// caps: none
// Tapestry (view): the Folders page of Behind the scenes: where filing looks and writes, three folders of this vault in
// one box (Inbox folder, Notes folder, Sources folder). They are saved in the plugin's own settings; filing reads them
// at its next run. Nothing on Home changes here: no picture. (The page id stays `startup`.)
// Tested in Node: tapestry/test/settings/engine-startup-page.test.js.
const { drawHint, drawBox, drawFieldRow } = require('./page-controls.ts');

const HINT = 'Nothing on Home changes here.';
const FILING_HINT =
  'Loom files notes from the Inbox folder into the Notes folder and keeps the original in the Sources folder.';

type FolderField = { label: string; key: string; placeholder: string };

// every label is a draft the user approves
const FIELDS: FolderField[] = [
  { label: 'Inbox folder', key: 'inboxFolder', placeholder: 'Inbox/Raw' },
  { label: 'Notes folder', key: 'notesFolder', placeholder: 'Zettels' },
  { label: 'Sources folder', key: 'sourcesFolder', placeholder: 'Sources' }
];

/** A text row for one folder: it saves when changed, then the page is drawn again with the cleaned value. */
function drawFolderField(tab: any, box: any, field: FolderField): void {
  const folders = tab.plugin.getFilingFolders();
  drawFieldRow(box, {
    label: field.label,
    value: folders[field.key],
    key: 'en-' + field.key,
    placeholder: field.placeholder,
    onChange: (text) => tab.plugin.saveFiling({ [field.key]: text }).then(() => tab.render())
  });
}

/** @returns the Folders page */
function getStartupPage(tab: any) {
  return {
    id: 'startup',
    title: 'Folders',
    draw: (body) => {
      drawHint(body, HINT);
      drawHint(body, FILING_HINT);
      const box = drawBox(body);
      for (const field of FIELDS) drawFolderField(tab, box, field);
    }
  };
}

if (typeof module !== 'undefined') module.exports = { getStartupPage };
