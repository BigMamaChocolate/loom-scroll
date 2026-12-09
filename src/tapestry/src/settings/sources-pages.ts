// caps: none
// Tapestry (view): the Sources pages of the Personal settings, as the approved mock: YouTube (the playlist to
// follow, the waiting list and a Takeout file), Pinterest boards (one row a board,
// each its own page) and the Clippings folder.
// `tab` is the settings tab; the pages read and write the same saved fields as before (artBoards, clips) and call the
// same YouTube controller.
// getSourcePages(tab, values) -> the sub-pages of the Sources page
// getSourcesPage(tab, values) -> the Sources page itself: one line and one action for each source, each with its row
// The pages themselves live one file a source (sources-youtube-page.ts, sources-boards-page.ts, sources-clips-page.ts,
// calendar-pages.ts); this file picks them and re-exports, so no caller changes (S2).
// Tested in Node: tapestry/test/settings/sources-pages.test.js and the other sources-*.test.js files.
const { SOURCE_PAGE: CALENDAR_PAGE } = require('./calendar-pages.ts');
const { drawPageRow } = require('./list-and-pages.ts');
const { drawBox } = require('./page-controls.ts');
const { SOURCE_PAGE: YOUTUBE_PAGE } = require('./sources-youtube-page.ts');
const { SOURCE_PAGE: BOARDS_PAGE } = require('./sources-boards-page.ts');
const { SOURCE_PAGE: CLIPS_PAGE } = require('./sources-clips-page.ts');

/** One source's page record: its id, whether this build has it, its sub-page, and its block on the Sources page. */
interface SourcePage {
  id: string;
  isOn: (plugin: any) => boolean;
  getPage: (tab: any, values: any) => any;
  drawBlock: (tab: any, body: any) => void;
}

/** The sources, in the start card's order. */
const DEFAULT_SOURCES: SourcePage[] = [CALENDAR_PAGE, YOUTUBE_PAGE, BOARDS_PAGE, CLIPS_PAGE];

/**
 * The sources this plugin started (plugin.sources, each entry { id, record }, the record holding its page), or the
 * default list while it has none (the tests' fake plugins). An entry with no page is left out.
 */
function getSourceList(plugin: any): SourcePage[] {
  const started = plugin && Array.isArray(plugin.sources) ? plugin.sources : null;
  if (!started) return DEFAULT_SOURCES;
  return started.map((entry: any) => entry && entry.record && entry.record.page).filter(Boolean);
}

/** The records of `sources` this build has; an entry that is not a whole record is left out. */
function getActiveSources(tab: any, sources: SourcePage[]): SourcePage[] {
  return sources.filter(
    (source) =>
      !!source &&
      typeof source.isOn === 'function' &&
      typeof source.getPage === 'function' &&
      typeof source.drawBlock === 'function' &&
      source.isOn(tab.plugin)
  );
}

/** The Sources sub-pages this build has: calendar, YouTube likes, Pinterest boards, the Clippings folder. */
function getSourcePages(tab: any, values: any, sources: SourcePage[] = getSourceList(tab.plugin)) {
  return getActiveSources(tab, sources).map((source) => source.getPage(tab, values));
}

/**
 * The Sources page itself: for each source, in the start card's order, its row (it opens the source's own page) as the
 * block's header, then its line and its one action. The page lays out its rows itself (hasOwnRows).
 */
function getSourcesPage(tab: any, values: any, sources: SourcePage[] = getSourceList(tab.plugin)) {
  const active = getActiveSources(tab, sources);
  const children = active.map((source) => source.getPage(tab, values));
  return {
    id: 'sources',
    title: 'Sources',
    getValue: () => values.sources,
    hasOwnRows: true,
    draw: (body, open) => {
      children.forEach((child, index) => {
        if (index > 0) body.createDiv({ cls: 'wh-pg-source-sep', attr: { 'aria-hidden': 'true' } });
        drawPageRow(drawBox(body), child, open); // (the source's own row heads its block)
        active[index].drawBlock(tab, body);
      });
    },
    children
  };
}

if (typeof module !== 'undefined') module.exports = { getSourcePages, getSourcesPage, getSourceList, DEFAULT_SOURCES };
