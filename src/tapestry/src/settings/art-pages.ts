// caps: none
// Tapestry (view): the Art folder and Which cards pages of the Personal settings, as the approved mock. Art folder
// is one Folder field and one hint line with the picture count. Which cards is one switch for each of the card
// types that may wear a picture. Both save the same art field as ever (art.folder, art.off) through the tab's
// saveArtPatch.
// Tested in Node: tapestry/test/settings/art-pages.test.js.
const { getWhCleanArt, WH_FEED_TYPES } = require('../../../shuttle/src/look/look.ts');
const { drawHint, drawBox, drawLineRow, drawFieldRow } = require('./page-controls.ts');

const STAYS_PUT = '. They stay where they are.';
const DEFAULT_FOLDER = 'Attachments/Art';
const NOT_USED_YET = 'Used only while "Fill empty cards with a picture" is on.';

const getArt = (tab: any) => tab.plugin.settings.art || getWhCleanArt(null);

/** @returns the Art folder page */
function getArtPage(tab: any) {
  return {
    id: 'art',
    title: 'Art folder',
    draw: (body) => {
      const art = getArt(tab);
      const box = drawBox(body);
      const hint = drawHint(body, tab.getArtCount(art.folder) + STAYS_PUT);
      drawFieldRow(box, {
        label: 'Folder',
        value: art.folder,
        placeholder: DEFAULT_FOLDER,
        key: 'art-folder',
        onChange: (text) => {
          tab.saveArtPatch(art, { folder: text });
          hint.setText(tab.getArtCount(text) + STAYS_PUT);
        }
      });
    }
  };
}

/** @returns the Which cards page */
function getArtCardsPage(tab: any) {
  return {
    id: 'artcards',
    title: 'Which cards',
    draw: (body) => {
      const art = getArt(tab);
      if (!art.fallback) drawHint(body, NOT_USED_YET);
      const box = drawBox(body);
      for (const type of WH_FEED_TYPES) {
        const isOn = !art.off[type.id];
        const row = drawLineRow(box, type.name);
        tab.switchBtn(row, {
          isOn,
          label: 'Picture for ' + type.name,
          key: 'art-' + type.id,
          onClick: () => {
            const off = Object.assign({}, art.off);
            if (isOn) off[type.id] = true;
            else delete off[type.id];
            tab.saveArtPatch(art, { off });
          }
        });
      }
    }
  };
}

if (typeof module !== 'undefined') module.exports = { getArtPage, getArtCardsPage };
