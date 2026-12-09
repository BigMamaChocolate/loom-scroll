// caps: none
// Tapestry (view): the Off Home's settings, the Tags page: one tag field per card above the scroll (the table card ->
// tag, defaults in bolts tag-cards.ts), then the table of every tag in the vault. Rows are the settings' own field rows
// (page-controls.ts). A changed tag is saved and the tag-notes job runs again, so the cards follow at once.
// drawCardTags(tab, body): `tab` is the settings tab (settings-tab.ts). Tested in Node:
// tapestry/test/settings/card-tags-page.test.js.
const { getCardTagRows, getCardTagsSaved } = require('../../../shuttle/src/home/card-tag-rows.ts');
const { drawHint, drawBox, drawFieldRow } = require('./page-controls.ts');

const HINT =
  'Each card below is filled by notes that carry its tag. Add the tag to any note. ' +
  'Change the tag here if you use another word.';

function drawCardTags(tab: any, body: any) {
  drawHint(body, HINT);
  const box = drawBox(body);
  box.addClass('wh-pg-aligned'); // (names in one column, so the fields start at one edge)
  for (const row of getCardTagRows(tab.plugin.settings.cardTags)) {
    drawFieldRow(box, {
      label: row.name,
      value: '#' + row.tag,
      placeholder: '#' + row.placeholder,
      key: 'card-tag-' + row.cardId,
      onChange: async (text: string) => {
        await tab.save({ cardTags: getCardTagsSaved(tab.plugin.settings.cardTags, row.cardId, text) });
        const home = tab.plugin.home;
        if (home && home.retag) await home.retag();
      }
    });
    drawHint(box, row.shows);
  }
}

if (typeof module !== 'undefined') module.exports = { drawCardTags };
