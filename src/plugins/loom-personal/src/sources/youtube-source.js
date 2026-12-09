// caps: network
// YouTube as a source: its start (the like commands and the 10-minute poll, PC and phone) and its page.
// start(plugin, deps) -> the YouTube controller (it is plugin.youtube), or null without Platform
const { setUpYouTubeLikes } = require('../youtube-likes-setup.js');
const { SOURCE_PAGE } = require('../../../../tapestry/src/settings/sources-youtube-page.ts');

const YOUTUBE_SOURCE = {
  id: 'youtube',
  start: (plugin, deps) => setUpYouTubeLikes(plugin, deps),
  page: SOURCE_PAGE
};

if (typeof module !== 'undefined') module.exports = { YOUTUBE_SOURCE };
