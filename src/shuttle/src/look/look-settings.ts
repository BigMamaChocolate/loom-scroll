// caps: none
// Shuttle: Home's settings, no Obsidian in it (tested in Node: test/look/look-settings.test.js).
//  - WH_SETTINGS: every known top-level data.json key, its cleaner and (where needed) its default: the one table
//    (add new keys there). WH_SETTINGS_KEYS (key -> cleaner) and the defaults are derived from it.
//  - getWhNormalizeSettings: whatever data.json holds -> safe settings, unknown keys under `kept`, plus `v`.
//  - getSettingsVersion: the layout version a saved file has (0 = from before the field); the feed order helpers.
const { getCleanPlacements, getCleanPicturePaths } = require('./picture-placement.ts');
const { getCleanCardArt } = require('./card-art.ts');
const { getCleanTides } = require('../home/tides-memory.ts');
const { getCleanTagAccounts } = require('../home/tag-accounts.ts');
const { getCleanHomeTag } = require('../home/home-tag-setting.ts');
const { getCleanSeatsFilled } = require('../home/sample-seats.ts');
const { getCleanCalendarLinks } = require('./calendar-links-setting.ts');
const { getCleanPark } = require('../home/park-note.ts');
const { getCleanCardTags } = require('../../../bolts/src/tag-cards/tag-cards.ts');
const {
  WH_DARK,
  WH_LIGHT,
  WH_DEFAULT_DARK,
  WH_KEPT_DARK,
  WH_DEFAULT_LIGHT,
  WH_IMAGES,
  WH_TONES,
  WH_TYPE_IDS
} = require('./look-data.ts');
// the Personal plugin's own saved lists, cleaned where they are used (both pure, caps none)
const { getCleanTagRules } = require('../home/tag-backfill.ts');
const { getCleanTopics } = require('../home/topic-tags.ts');
const { getCleanClips } = require('./clips-settings.ts');
const { getCleanScratchLabels } = require('./scratch-labels-settings.ts');
const { getCleanProjectIdea } = require('../home/project-idea-setting.ts');
const { getWhFilingDefaults, getWhCleanFiling } = require('./filing-settings.ts');
const {
  getWhCleanFolders,
  getWhCleanHubFolder,
  getWhCleanShotsFolder,
  getWhCleanScratchPagePath
} = require('./folders-settings.ts');
const { getCleanFirstRun } = require('../../../bolts/src/first-run/first-run-step.ts');
const { getCleanArtBoards, getCleanBoardArt } = require('./art-boards-settings.ts');
const { getCleanYoutubePlaylist } = require('./youtube-playlist-setting.ts');

/** Notes used per drafted answer: at most this many. */
const WH_DRAFT_MAX_NOTES = 30;
/** The put-aside cards and the label cache keep only this many of their newest entries. */
const WH_KEEP_NEWEST = 300;

// ---------- settings ----------
// the defaults: each row of WH_SETTINGS gives its own
function getWhDefaultSettings() {
  const settings: any = {};
  for (const { key, clean, initial } of WH_SETTINGS) settings[key] = initial ? initial() : clean(undefined);
  return Object.assign(settings, { v: WH_SETTINGS_VERSION, kept: {} });
}

// Pictures (step 3b): the art folder (a vault folder of images; empty means the default one) and the image-only
// fallback: on for every card type unless a type is in `off`.
const WH_ART_FOLDER = 'Attachments/Art';
function getWhCleanArt(raw) {
  const result = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {},
    known = new Set(WH_TYPE_IDS),
    off = {};
  if (result.off && typeof result.off === 'object')
    for (const identifier of Object.keys(result.off))
      if (known.has(identifier) && result.off[identifier] === true) off[identifier] = true;
  return {
    folder:
      (typeof result.folder === 'string'
        ? result.folder
            .trim()
            .replace(/\\/g, '/')
            .replace(/^\/+|\/+$/g, '')
        : '') || WH_ART_FOLDER,
    fallback: result.fallback !== false,
    off
  };
}

// The Draft answers part's settings (Answer Bank's, minus its model overrides): the notes folder, how many notes feed
// one answer, and the voice.
function getWhDraftDefaults() {
  return { folder: 'Answer Bank', topK: 8, voice: 'First person, plain and direct, no buzzwords, no flattery.' };
}
function getWhCleanDraft(raw) {
  const payload = getWhDraftDefaults(),
    result = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const folder = typeof result.folder === 'string' ? result.folder.trim().replace(/^\/+|\/+$/g, '') : '';
  const key = Math.round(Number(result.topK));
  return {
    folder: folder || payload.folder,
    topK: key >= 1 && key <= WH_DRAFT_MAX_NOTES ? key : payload.topK,
    voice: typeof result.voice === 'string' && result.voice.trim() ? result.voice : payload.voice
  };
}

// The Behind the scenes part's old Python-engine settings (Therapy and the old carry-over still read them; Loom
// Personal's own filing settings are `filing`).
function getWhEngineDefaults() {
  return {
    engineFolder: '',
    autoStart: true,
    stopWithObsidian: true,
    searchOtherVaults: false,
    pythonCommand: ''
  };
}
function getWhCleanEngine(raw) {
  const payload = getWhEngineDefaults(),
    result = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const getText = (text) => (typeof text === 'string' ? text.trim() : '');
  return {
    engineFolder: getText(result.engineFolder) || payload.engineFolder,
    autoStart: typeof result.autoStart === 'boolean' ? result.autoStart : payload.autoStart,
    stopWithObsidian: typeof result.stopWithObsidian === 'boolean' ? result.stopWithObsidian : payload.stopWithObsidian,
    searchOtherVaults:
      typeof result.searchOtherVaults === 'boolean' ? result.searchOtherVaults : payload.searchOtherVaults,
    pythonCommand: getText(result.pythonCommand)
  };
}

// parts = { partId: false } for the parts switched off (the default is on, so only off is saved); migrated = ids of the
// carry-over steps that have run (an old true/false becomes []).
function getWhCleanParts(raw) {
  const out = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw))
    for (const k of Object.keys(raw)) if (raw[k] === false) out[k] = false;
  return out;
}

// Keep "never" and times still ahead; drop what has run out (the newest 300 at most).
function getWhCleanAway(raw, now?) {
  const text = now || Date.now(),
    out = {};
  const keys = raw && typeof raw === 'object' ? Object.keys(raw) : [];
  for (const k of keys) if (raw[k] === 'never' || (typeof raw[k] === 'number' && raw[k] > text)) out[k] = raw[k];
  return getWhNewest(out);
}

// keep only the newest WH_KEEP_NEWEST entries of a record (the last added)
function getWhNewest(record) {
  const keys = Object.keys(record);
  if (keys.length <= WH_KEEP_NEWEST) return record;
  return Object.fromEntries(keys.slice(keys.length - WH_KEEP_NEWEST).map((key) => [key, record[key]]));
}

// Loom's decisions ({ cardKey: { status, ... } }) and undo log ([{ label, ops }]) live in data.json too; keep only
// well-formed entries.
function getWhCleanDecisions(raw) {
  const isEntry = ([, value]) => value && typeof value === 'object' && typeof value.status === 'string';
  return raw && typeof raw === 'object' ? Object.fromEntries(Object.entries(raw).filter(isEntry)) : {};
}
function getWhCleanUndo(raw) {
  return Array.isArray(raw) ? raw.filter((rawItem) => rawItem && typeof rawItem === 'object') : [];
}

// The label cache (labels.js): { "cardId@mtime": { m: motif id, w: word } }. The model's answers were checked before
// they were stored, so this only keeps well-formed entries (strings, a word of letters up to 12) and the newest 300;
// labels.js checks the motif id again when it is used.
function getWhCleanLabelCacheRaw(raw) {
  const out = {};
  const record = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const key of Object.keys(record)) {
    const entry = record[key];
    if (entry && typeof entry === 'object') out[key] = getWhCleanLabel(entry);
  }
  return getWhNewest(out);
}

// one label: a motif id of up to 20 letters or digits and a word of up to 12 letters; anything else becomes ''
function getWhCleanLabel(entry) {
  return {
    m: typeof entry.m === 'string' && /^[A-Za-z0-9]{0,20}$/.test(entry.m) ? entry.m : '',
    w: typeof entry.w === 'string' && /^[A-Za-z]{0,12}$/.test(entry.w) ? entry.w : ''
  };
}

// the feed's own order (null = the default), the hidden types and the colour picked for each type
function getWhCleanFeed(raw) {
  const feed = raw && typeof raw === 'object' ? raw : {};
  const toneIds = new Set(WH_TONES.map((whTonesitem) => whTonesitem.id));
  const hidden = {},
    colour = {};
  for (const identifier of WH_TYPE_IDS) {
    if (feed.hidden && feed.hidden[identifier] === true) hidden[identifier] = true;
    if (feed.colour && toneIds.has(feed.colour[identifier])) colour[identifier] = feed.colour[identifier];
  }
  return { order: getWhCleanOrder(feed.order), hidden, colour };
}

// keep their order, drop unknown ids, add any type they have never seen at the end; the default order is null
function getWhCleanOrder(raw) {
  if (!Array.isArray(raw)) return null;
  const known = new Set(WH_TYPE_IDS),
    seen = new Set();
  const kept = raw.filter((orderItem) => known.has(orderItem) && !seen.has(orderItem) && seen.add(orderItem));
  const order = kept.concat(WH_TYPE_IDS.filter((whTypeIdsitem) => !seen.has(whTypeIdsitem)));
  return order.join() === WH_TYPE_IDS.join() ? null : order;
}

// the day of the last daily Promote Scratch (YYYYMMDD), or ''
const WH_SAVED_DAY = /^\d{8}$/;
function getWhCleanScratchDay(value) {
  return typeof value === 'string' && WH_SAVED_DAY.test(value) ? value : '';
}

/** The version of the data.json layout. Bump it only with a carry-over step for the older files. */
const WH_SETTINGS_VERSION = 1;

// Every top-level key the Personal plugin keeps in data.json, each with the cleaner that reads it (value in, safe
// value out). This table is the one list: a key not named here is moved under `kept` on load (never dropped), and
// plugins/loom-personal/test/settings-write-keys.test.js fails when the plugin writes a key that is missing here.
// Add a new saved setting here first.
// the palette and banner picks: a known id, or the default
function getLookPick(list, fallback) {
  const isKnown = (value) => list.some((entry) => entry.id === value);
  return (value) => (isKnown(value) ? value : fallback);
}
// one row per saved key: its cleaner, and `initial` where the default is not what the cleaner gives for nothing saved
// flags: deviceOrder = stays on this device (loom-personal device-state.js DEVICE_KEYS); the number is its place in
// that list; isShownOnHome: false = Home never reads it
// (settings-save-methods.js NOT_ABOUT_HOME: a save of it draws no Home)
type SettingRow = {
  key: string;
  clean: (value: any) => any;
  initial?: () => any;
  deviceOrder?: number;
  isShownOnHome?: boolean;
};
const getPicturePath = (key) => (value) => getCleanPicturePaths({ [key]: value })[key];
const WH_SETTINGS: SettingRow[] = [
  { key: 'follow', clean: (value) => value !== false },
  { key: 'base', clean: (value) => (value === 'light' ? 'light' : 'dark') },
  { key: 'dark', clean: getLookPick(WH_DARK, WH_KEPT_DARK), initial: () => WH_DEFAULT_DARK },
  { key: 'light', clean: getLookPick(WH_LIGHT, WH_DEFAULT_LIGHT) },
  // the user's own accent colour (#RRGGBB, picked on the Colours page); '' = the palette's own
  { key: 'accent', clean: (value) => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '') },
  { key: 'img', clean: getLookPick(WH_IMAGES, 'plain') },
  { key: 'ownImage', clean: getPicturePath('ownImage') },
  // when "Got it" was last pressed (ISO)
  {
    key: 'seen',
    deviceOrder: 4,
    isShownOnHome: false, // "Got it": the recap slot closes itself
    clean: (value) => (typeof value === 'string' && !isNaN(Date.parse(value)) ? value : '')
  },
  // feed cards put aside: { cardKey: until-ms | 'never' }
  { key: 'away', clean: (value) => getWhCleanAway(value) },
  { key: 'decisions', clean: getWhCleanDecisions },
  { key: 'undo', deviceOrder: 3, clean: getWhCleanUndo },
  { key: 'parts', clean: getWhCleanParts },
  { key: 'draft', clean: getWhCleanDraft, initial: getWhDraftDefaults },
  {
    key: 'engine',
    isShownOnHome: false, // search and start-up choices
    clean: getWhCleanEngine,
    initial: getWhEngineDefaults
  },
  {
    key: 'filing',
    isShownOnHome: false, // inbox folders and tuning: the filer reads them
    clean: getWhCleanFiling,
    initial: getWhFilingDefaults
  },
  {
    key: 'migrated',
    isShownOnHome: false, // the old-plugin carry-over marker
    clean: (value) => (Array.isArray(value) ? value.filter((entry) => typeof entry === 'string') : [])
  },
  { key: 'art', clean: getWhCleanArt, initial: () => ({ folder: WH_ART_FOLDER, fallback: true, off: {} }) },
  { key: 'picturePlacement', clean: getCleanPlacements },
  // one card's own picture, place and glyph, set from its ⚙ button on Home (card-art.ts)
  { key: 'cardArt', clean: getCleanCardArt },
  // optional local-model labels (labels.js); on by default, and silent when Ollama is off
  { key: 'labels', clean: (value) => value !== false },
  { key: 'labelCache', deviceOrder: 1, clean: getWhCleanLabelCacheRaw },
  { key: 'feed', clean: getWhCleanFeed },
  // the day of the last daily Promote Scratch
  { key: 'scratchPromotedOn', deviceOrder: 5, clean: getWhCleanScratchDay },
  // the day "Enough for today" was tapped on the Scratch page's come-back card (YYYY-MM-DD), or '' (this device)
  {
    key: 'scratchEnoughOn',
    deviceOrder: 6,
    isShownOnHome: false, // "Enough for today": the Scratch card draws itself
    clean: (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '')
  },
  // the vault path of the Scratch page (home/scratch-page-files.ts); no settings screen yet
  { key: 'scratchPagePath', clean: getWhCleanScratchPagePath },
  // the label names of the Scratch page (Todo Buy Idea Later by default); edited in settings > Scratch labels
  { key: 'scratchLabels', clean: getCleanScratchLabels },
  // the review card: Scratch notes it was told not to ask about again, and the last kind the user filed with
  {
    key: 'reviewNeverAsk',
    isShownOnHome: false, // paths the review card no longer asks about (the card redraws itself)
    clean: (value) => (Array.isArray(value) ? value.filter((path) => typeof path === 'string') : [])
  },
  {
    key: 'reviewLastKind',
    isShownOnHome: false, // the kind remembered for the next review answer
    clean: (value) => (typeof value === 'string' ? value : '')
  },
  // the stamp (YYYYMMDD-HHMMSS) of the newest thing that arrived from the phone: the sign-of-life line's time
  {
    key: 'lastFromPhone',
    isShownOnHome: false, // the sign-of-life line's stamp
    clean: (value) => (typeof value === 'string' && /^\d{8}-\d{6}$/.test(value) ? value : '')
  },
  // the one project idea (make a project of loose todos) and the ones seen (home/project-idea-setting.ts); it syncs
  { key: 'projectIdea', clean: getCleanProjectIdea },
  // the start card's saved step (home, ai, sources, done), written once on a fresh vault's first load; '' = never
  { key: 'firstRun', clean: getCleanFirstRun },
  // true from a fresh vault's first load until its six tutorial notes are made (once; never set on a vault with data)
  { key: 'tutorialsPending', clean: (value) => value === true },
  // the folder -> tag rules of "Tag untagged notes" (an empty list stays empty)
  {
    key: 'tagRules',
    isShownOnHome: false, // folder rules for the tagging window
    clean: getCleanTagRules
  },
  // the approved topic list of "Tag notes by topic" (none means intake works as it always did)
  {
    key: 'topics',
    isShownOnHome: false, // the approved topic list: the tagging windows and the filing guesses read it
    clean: getCleanTopics
  },
  // the folder the Web Clipper saves into: its notes get a short summary (bolts clip-summary), default Clippings
  { key: 'clips', clean: getCleanClips },
  // the Pinterest boards that give stand-in cards their pictures (synced), and the links this device remembers for them
  // (device state only: device-state.js keeps it out of data.json)
  { key: 'artBoards', clean: getCleanArtBoards },
  { key: 'boardArt', deviceOrder: 7, clean: getCleanBoardArt },
  // the YouTube playlist (its bare id) whose first 15 videos come in like likes, no sign-in (youtube-playlist-feed)
  { key: 'youtubePlaylist', clean: getCleanYoutubePlaylist },
  // the scroll past today: when each note was last shown, tides asked for today (home/tides-memory.ts)
  { key: 'tides', deviceOrder: 2, clean: getCleanTides },
  // the Tags table (tags as accounts: order and where each shows; home/tag-accounts.ts); it syncs
  { key: 'tagAccounts', clean: getCleanTagAccounts },
  // the phone Home's last topic pick (a tag key, '' = Everything; home/home-tag-setting.ts); no settings screen
  {
    key: 'homeTag',
    isShownOnHome: false, // the Home topic pick: the view that picked it draws its own feed
    clean: getCleanHomeTag
  },
  // a check, not a feature: Home runs the look rule table on the live page and logs each fault (home-look-rows.ts)
  { key: 'debugRules', clean: (value) => value === true },
  // the private Apple calendar links, one entry per calendar: [{ link, name }] (secrets: never logged or shown;
  // plugin src/calendar-refresh.js reads them). Empty until the settings rows exist.
  { key: 'calendarLinks', clean: getCleanCalendarLinks },
  // the Park folder and tag of the Home box while the AI is Off (home/park-note.ts)
  { key: 'park', clean: getCleanPark },
  // the table card -> tag: the tag that feeds each Home card while the AI is Off (bolts tag-cards.ts)
  { key: 'cardTags', clean: getCleanCardTags },
  // the empty seats whose sample has gone, by card label, once the seat held a real card (home/sample-seats.ts)
  {
    key: 'sampleSeatsFilled',
    isShownOnHome: false, // set while Home draws a seat: a real card is already in it
    clean: getCleanSeatsFilled
  },
  // the vault folder names the user changed (Folder names page): only the changed ones; none = today's names
  { key: 'folders', clean: getWhCleanFolders },
  // folders on this PC outside the vault (absolute paths, so they stay on this device, never synced to a phone): the
  // hub folder ('' = off; never set = a _hub beside the vault is adopted once) and the phone screenshots folder
  { key: 'hubFolder', deviceOrder: 8, isShownOnHome: false, clean: getWhCleanHubFolder },
  { key: 'shotsFolder', deviceOrder: 9, isShownOnHome: false, clean: getWhCleanShotsFolder }
];
// the cleaner map every reader uses, derived from the table (same keys, same order)
const WH_SETTINGS_KEYS = Object.fromEntries(WH_SETTINGS.map((row) => [row.key, row.clean]));
// the keys flagged deviceOrder, and the keys flagged isShownOnHome: false, derived from the table (the plugin adds the
// keys that are not rows)
const WH_DEVICE_KEYS = WH_SETTINGS.filter((row) => row.deviceOrder)
  .sort((left, right) => left.deviceOrder - right.deviceOrder)
  .map((row) => row.key);
const WH_NOT_ABOUT_HOME_KEYS = WH_SETTINGS.filter((row) => row.isShownOnHome === false).map((row) => row.key);
// `v` (the layout version) and `kept` (keys this build does not know) are written by the loader itself
const WH_SETTINGS_OWN_KEYS = ['v', 'kept'];

const getWhRecord = (raw) => (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});

/** @returns the top-level keys of a saved file that the table does not know (they will be kept under `kept`) */
function getWhUnknownKeys(raw) {
  return Object.keys(getWhRecord(raw)).filter(
    (key) => !(key in WH_SETTINGS_KEYS) && !WH_SETTINGS_OWN_KEYS.includes(key)
  );
}

/** @returns the layout version a saved file says it has; a file from before the field (or junk) is 0 */
function getSettingsVersion(raw) {
  const version = getWhRecord(raw).v;
  return Number.isInteger(version) && version > 0 ? version : 0;
}

function getWhNormalizeSettings(raw) {
  const result = getWhRecord(raw),
    oldKept = getWhRecord(result.kept);
  const settings: any = {};
  // a key an older build kept, which this build now knows, comes back out of `kept`
  for (const [key, clean] of Object.entries(WH_SETTINGS_KEYS))
    settings[key] = clean(key in result ? result[key] : oldKept[key]);
  const kept = {};
  for (const key of Object.keys(oldKept)) if (!(key in WH_SETTINGS_KEYS)) kept[key] = oldKept[key];
  for (const key of getWhUnknownKeys(result)) kept[key] = result[key];
  // no saved settings at all = a fresh install: it starts in the starter palette
  if (Object.keys(result).length === 0) settings.dark = WH_DEFAULT_DARK;
  return Object.assign(settings, { v: WH_SETTINGS_VERSION, kept });
}

function getWhFeedOrder(feed) {
  return feed && feed.order ? feed.order : WH_TYPE_IDS;
}
function getWhFeedChanged(feed) {
  return !!(feed && (feed.order || Object.keys(feed.hidden || {}).length || Object.keys(feed.colour || {}).length));
}
function getWhMoveType(feed, identifier, delta) {
  const order = getWhFeedOrder(feed).slice(),
    index = order.indexOf(identifier),
    inner = index + delta;
  if (index < 0 || inner < 0 || inner >= order.length) return feed;
  [order[index], order[inner]] = [order[inner], order[index]];
  return Object.assign({}, feed, { order: order.join() === WH_TYPE_IDS.join() ? null : order });
}

if (typeof module !== 'undefined')
  module.exports = {
    WH_SETTINGS,
    WH_SETTINGS_KEYS,
    WH_DEVICE_KEYS,
    WH_NOT_ABOUT_HOME_KEYS,
    WH_SETTINGS_VERSION,
    getWhDefaultSettings,
    getWhNormalizeSettings,
    getWhUnknownKeys,
    getSettingsVersion,
    getWhCleanScratchDay,
    getWhCleanScratchPagePath,
    getWhCleanParts,
    getWhCleanArt,
    getWhCleanLabelCacheRaw,
    getWhDraftDefaults,
    getWhCleanDraft,
    getWhEngineDefaults,
    getWhCleanEngine,
    getWhFilingDefaults,
    getWhCleanFiling,
    getWhCleanAway,
    getWhFeedOrder,
    getWhFeedChanged,
    getWhMoveType
  };
