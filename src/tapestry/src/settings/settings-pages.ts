// caps: none
// Tapestry (view): the Personal settings as pages for the list-and-pages frame: the first page (six rows) and what
// each page holds. A page only names the sections of the old Look, Your feed and Parts tabs that it draws; the
// sections themselves are the tab's own draw methods, unchanged. `tab` is the settings tab.
const { getRowValues, getSourceFacts } = require('./settings-row-values.ts');
const { isPhoneDevice } = require('../home/home-constants.ts');
const { getSourcesPage, getSourceList } = require('./sources-pages.ts');
const { getColoursPage } = require('./colours-page.ts');
const { getPicturesPage } = require('./pictures-page.ts');
const { getEnginePage } = require('./engine-page.ts');
const { getAiPage } = require('./ai-section.ts');
const { getParkPage } = require('./park-page.ts');
const { getFoldersPage, PERSONAL_FOLDER_KEYS } = require('./folders-page.ts');
const { drawCardTags } = require('./card-tags-page.ts');
const { getCardTagRows } = require('../../../shuttle/src/home/card-tag-rows.ts');
const { getCleanPark } = require('../../../shuttle/src/home/park-note.ts');

/** @returns the first page, with every page below it, for the plugin the tab belongs to */
function getSettingsPages(tab: any) {
  const plugin = tab.plugin;
  const isEngineOn = !!(plugin.features && plugin.features.isOn('engine'));
  const sources = getSourceList(plugin);
  const values = getRowValues(
    {
      settings: plugin.settings,
      ...getSourceFacts(plugin, sources),
      isPhone: isPhoneDevice(),
      isEngineOn,
      isEngineRunning: !!plugin.status,
      isAiOff: !!plugin.noAsk,
      tagCardCount: plugin.noAsk ? getCardTagRows(plugin.settings.cardTags).length : 0,
      artCount: tab.getArtImageCount((plugin.settings.art || {}).folder)
    },
    sources
  );
  return {
    id: 'home',
    title: 'Loom',
    getNote: () => tab.getBuildText(),
    children: [
      getAiPage(plugin),
      getSourcesPage(tab, values),
      getColoursPage(tab, values),
      getPicturesPage(tab, values),
      {
        id: 'cards',
        title: 'Cards',
        draw: (body) => tab.drawCardsList(body)
      },
      {
        id: 'tags',
        title: 'Tags',
        getValue: () => values.tags,
        draw: (body) => {
          if (plugin.noAsk) drawCardTags(tab, body); // (AI Off: the tag that feeds each card)
          tab.drawTagsTable(body);
        }
      },
      getEnginePage(tab, values),
      getParkPage(tab, { park: '#' + getCleanPark(plugin.settings.park).tag }),
      getFoldersPage(tab, PERSONAL_FOLDER_KEYS)
    ]
  };
}

if (typeof module !== 'undefined') module.exports = { getSettingsPages };
