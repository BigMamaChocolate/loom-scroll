// caps: none
// Tapestry (view logic): what each row of the first settings page shows on its right (Personal build). Pure: the
// settings and a few facts about the build come in, short words go out.
const { WH_DARK, WH_DEFAULT_DARK, getWhPalette, WH_IMAGES } = require('../../../shuttle/src/look/look.ts');
const { getArtCountValue } = require('./settings-art-count.ts');

// (each source's own facts, such as whether it is set up, come from its record's getFacts and sit beside these)
type RowFacts = {
  settings: any;
  isPhone?: boolean;
  isEngineOn: boolean;
  isEngineRunning: boolean;
  isAiOff?: boolean;
  tagCardCount?: number;
  artCount?: number;
  [sourceFact: string]: any;
};

/** One source's page record, as far as the row values read it. */
interface SourceRecord {
  id: string;
  getFacts?: (plugin: any) => any;
  getRowValue?: (facts: RowFacts) => string;
  getSourcesWord?: (facts: RowFacts) => string;
}

/** The sources, in the start card's order: the one list of sources-pages.ts */
function getDefaultSources(): SourceRecord[] {
  // (loaded when asked for: the page files need this file)
  return require('./sources-pages.ts').DEFAULT_SOURCES;
}

/** @returns what each source's record says about the plugin, merged (for getRowValues) */
function getSourceFacts(plugin: any, sources: SourceRecord[] = getDefaultSources()) {
  return Object.assign({}, ...sources.map((source) => (source.getFacts ? source.getFacts(plugin) : {})));
}

/** @returns the words of the Sources row: what each source says it has set up, joined */
function getSourcesText(facts: RowFacts, sources: SourceRecord[]): string {
  return sources
    .map((source) => (source.getSourcesWord ? source.getSourcesWord(facts) : ''))
    .filter(Boolean)
    .join(', ');
}

/** @returns the Behind the scenes words: Off while the AI is Off (or its switch is), else Running or On */
function getEngineText(facts: RowFacts): string {
  if (facts.isAiOff || !facts.isEngineOn) return 'Off';
  return facts.isEngineRunning ? 'Running' : 'On';
}

/** @returns "2 cards", "1 card", or '' while no card is fed by a tag */
function getTagCardsText(count: number): string {
  if (!count) return '';
  return count + (count === 1 ? ' card' : ' cards');
}

/** @returns the value of each row of the first page and of the Sources sub-pages */
function getRowValues(facts: RowFacts, sources: SourceRecord[] = getDefaultSources()) {
  const { settings } = facts;
  const image = WH_IMAGES.find((item) => item.id === settings.img);
  const sourceValues: { [id: string]: string } = {};
  sources.forEach((source) => {
    if (source.getRowValue) sourceValues[source.id] = source.getRowValue(facts);
  });
  return {
    ...sourceValues,
    colours: getWhPalette(WH_DARK, settings.dark, WH_DEFAULT_DARK).name,
    pictures: image ? image.name : '',
    banner: image ? image.name : '',
    art: typeof facts.artCount === 'number' ? getArtCountValue(facts.artCount) : '',
    sources: getSourcesText(facts, sources),
    tags: getTagCardsText(facts.tagCardCount || 0),
    engine: getEngineText(facts)
  };
}

if (typeof module !== 'undefined') module.exports = { getRowValues, getSourceFacts };
