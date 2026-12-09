// caps: none
// Tapestry (view): the YouTube page of the Sources pages and its block on the Sources page: the playlist row (a link or
// id of a public or unlisted playlist; there is no sign-in) and, below it, the page for bringing in old likes from a
// Google Takeout file.
// getYoutubePage(tab, values) -> the YouTube sub-page; drawYoutubeBlock(tab, body) -> its block on Sources
// The controller (tab.plugin.youtube) gives bringInPlaylist(), chooseTakeoutFile(doc).
// Tested in Node: tapestry/test/settings/sources-youtube-page.test.js (and the other sources-youtube tests).
const { drawSteps, drawButtons } = require('./page-controls.ts');
const { drawPlaylistRow } = require('./sources-youtube-playlist-row.ts');

const TAKEOUT_STEPS = [
  'Open Google Takeout and press Deselect all.',
  'Tick "YouTube and YouTube Music", Playlists only, and export.',
  'Choose "Liked videos.csv" here.'
];

/** Runs a file step, tells a failure in words, and draws the page again. */
async function runStep(tab: any, run: () => unknown): Promise<void> {
  try {
    await run();
  } catch (error) {
    const { Notice } = require('obsidian'); // (loaded when a notice shows, so the row values load without Obsidian)
    new Notice('YouTube: ' + (error as Error).message);
  }
  tab.render();
}

function getYoutubePage(tab: any, values: any) {
  const youtube = tab.plugin.youtube;
  return {
    id: 'youtube',
    title: 'YouTube',
    getValue: () => values.youtube,
    draw: (body) => drawYoutubeBlock(tab, body),
    children: [getOldLikesPage(tab, youtube)]
  };
}

/** The YouTube block of the Sources page: the playlist row. */
function drawYoutubeBlock(tab: any, body: any): void {
  drawPlaylistRow(tab, body);
}

function getOldLikesPage(tab: any, youtube: any) {
  return {
    id: 'takeout',
    title: 'Takeout file',
    rowTitle: 'Bring in old likes from a Takeout file',
    draw: (body) => {
      drawSteps(body, TAKEOUT_STEPS);
      drawButtons(body, [
        {
          label: 'Choose file',
          isSolid: true,
          key: 'yt-choose',
          // Settings is its own window in Obsidian 1.15; the file chooser only opens in the window that was clicked
          onClick: (event) =>
            runStep(tab, () => youtube.chooseTakeoutFile(event && event.target && event.target.ownerDocument))
        }
      ]);
    }
  };
}

/** The saved playlist of the settings, or '' when none is set. */
const getPlaylist = (settings: any): string => String((settings && settings.youtubePlaylist) || '');

/** This source as one record: the Sources page loops over these (sources-pages.ts). */
const SOURCE_PAGE = {
  id: 'youtube',
  isOn: (plugin: any) => !!plugin.youtube,
  getPage: getYoutubePage,
  drawBlock: drawYoutubeBlock,
  getFacts: (plugin: any) => ({
    hasYoutube: !!plugin.youtube,
    isYoutubePlaylistSet: !!(plugin.youtube && getPlaylist(plugin.settings))
  }),
  getRowValue: (facts: any): string => (getPlaylist(facts.settings) ? 'Playlist set' : 'Not set up'),
  getSourcesWord: (facts: any): string => (facts.hasYoutube && facts.isYoutubePlaylistSet ? 'YouTube' : '')
};

if (typeof module !== 'undefined') module.exports = { getYoutubePage, drawYoutubeBlock, SOURCE_PAGE };
