// caps: notes-read
// Bolts (model) job `forgotten` (kind forgotten; subject: the note path): one finding per plain note, so the scroll
// past today (the tide channel) can bring old notes back. Which ones and in what order is the mapper's job
// (shuttle/src/maps/forgotten-map.ts); this job only lists them.
// reads: every .md note except those under a folder named templates, _attachments, _phone-inbox, Tucker or Sources
// (any depth, any case; user, 2026-11-07: captures never go in the scroll) or a hidden folder (.obsidian, where the
// plugin folder lives). A screenshot (a folder named Screenshots) waits out of the scroll until it is Kept, the status
// the Keep button writes (`type: screenshot`, `status: kept`; user, 2026-11-08: memory lane); a new, backlog or parked
// one, a note there that is not a screenshot, and anything in Screenshots\Let go stay out.
// data: path, folder (the top folder, "Notes" at the vault root), title (front-matter title, else the file name),
// line (one line that is not the title, pickCardLine; '' when none), pic (the first image embed's link, null when
// none), tags (the note's own tags, front matter and inline, as written minus the #; the mapper picks the card label
// from them).
// A kept screenshot differs in four ways: its title has no date (the name starts with the day it was taken), its line
// skips the first line of its text (that line is the title), its tags are the front matter ones plus its kind (the
// label word; "other" is none; the hashtags the picture's text happens to hold are not tags), and `taken` (the note's
// `taken` stamp, when it has one) dates it. A photo or clip carries `taken` too. A liked YouTube note (`site: youtube`)
// carries `watch` (its link), `liked` (the day) and the tag `youtube`. Every finding carries `notes`: the last two
// stamped `## Notes` lines, [{ when, text }] (the phone media card shows them). A liked video, a typed YouTube link, a
// photo and a clip also carry `isMediaNote: true`: the mapper leaves them out when their picture cannot be shown.
// cap 2000 is the floor and capPerNote 1 lets the runner keep a finding for every note the job reads (it makes one per
// note), so a vault past 2000 notes loses none: the runner keeps only the first max(cap, capPerNote x notes) findings.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { makeLoomFinding } = /** @type {any} */ (require('../make-finding/make-finding.ts'));
const { getFolderNames, getFolderPattern, getAnywherePattern, LET_GO_STATUS } = /** @type {any} */ (
  require('../folder-names/folder-names.ts')
);

const { pickCardLine } = /** @type {any} */ (require('../text/pick-note-line.ts'));
const { getIsSkipped } = /** @type {any} */ (require('../tag-skip/tag-skip.ts'));
const cardNote = /** @type {any} */ (require('../card-note/card-note.ts'));
const { getNoteKind } = /** @type {any} */ (require('../note-kinds/note-kinds.ts'));

const SKIPPED_FOLDER = /^(templates|_attachments|_phone-inbox)$/i;

const DEFAULT_SOURCES_FOLDER = 'Sources'; // (the filing setting's default; conv.sourcesFolder carries the saved one)
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}\s+/;
const TAKEN_STAMP = /^\d{4}-\d{2}-\d{2}/;
const TEXT_HEADING = '## Text';
const DAY_LENGTH = 10; // ('2024-06-14')
const CUT_NAME_LENGTH = 59; // (a liked video's file name is its title cut at 60 and trimmed: youtube-link-note.ts)
const ROOT_FOLDER = 'Notes';
const OTHER_KIND = 'other';
const IMAGE = '\\.(?:png|jpe?g|gif|webp|svg|bmp|avif)';
const WIKI_IMAGE = new RegExp('!\\[\\[([^\\]|#]+' + IMAGE + ')(?:[|#][^\\]]*)?\\]\\]', 'i');
const INLINE_TAG = /(?:^|\s)#([A-Za-z][\w/-]*)/g;
const MD_IMAGE = new RegExp('!\\[[^\\]]*\\]\\(<?([^)>\\s]+' + IMAGE + ')>?(?:\\s+"[^"]*")?\\)', 'i');

/** @param {{ fm?: any }} note @returns {boolean} a screenshot note the user has kept (Keep writes `status: kept`) */
function getIsKeptShot(note) {
  const props = note.fm || {};
  return props.type === 'screenshot' && props.status === 'kept';
}

/** The folders the scroll leaves out or treats on their own, by the folder names the conventions carry (today's
 * names without): the raw box the note engine reads, Tucker, the screenshots and the ones let go. */
function getScrollFolders(/** @type {any} */ conv) {
  const names = getFolderNames(conv && conv.folders);
  return {
    rawBox: getFolderPattern(names.inboxRaw, 'i'),
    tucker: getAnywherePattern(names.tucker, 'i'),
    sources: getAnywherePattern((conv && conv.sourcesFolder) || DEFAULT_SOURCES_FOLDER, 'i'),
    shots: getAnywherePattern(names.screenshots, 'i'),
    letGo: getAnywherePattern(names.screenshotsLetGo, 'i')
  };
}

/** @param {{ path: string, fm?: any }} note @param {any} [conv] @returns {boolean} whether the note may come back in
 * the scroll */
function getIsScrollNote(note, conv) {
  const where = getScrollFolders(conv);
  if (where.rawBox.test(String(note.path)) || where.tucker.test(String(note.path))) return false;
  if (where.sources.test(String(note.path))) return false;
  const folders = String(note.path).split('/').slice(0, -1);
  const isMachineFolder = folders.some((folder) => folder.startsWith('.') || SKIPPED_FOLDER.test(folder));
  if (!/\.md$/i.test(note.path) || isMachineFolder) return false;
  // (a note let go stays out wherever the let-go folder points: by its mark, and by the folder as named now)
  if (where.letGo.test(String(note.path)) || (note.fm && note.fm.status === LET_GO_STATUS)) return false;
  if (!where.shots.test(String(note.path))) return true;
  return getIsKeptShot(note);
}

/** @param {string} text @returns {string | null} the first image embed's link, wiki or markdown, whichever is first */
function getFirstPic(text) {
  const wiki = WIKI_IMAGE.exec(text);
  const markdown = MD_IMAGE.exec(text);
  const first = wiki && markdown ? (wiki.index < markdown.index ? wiki : markdown) : wiki || markdown;
  return first ? first[1].trim() : null;
}

/** @param {any} props @param {string} text @returns {string[]} front matter tags, then inline ones, no repeats */
function getTagsOf(props, text) {
  const property = props && props.tags;
  const listed = Array.isArray(property) ? property : String(property || '').split(/[\s,]+/);
  const inline = [...String(text || '').matchAll(INLINE_TAG)].map((found) => found[1]);
  const all = [...listed, ...inline].map((tag) => String(tag).trim().replace(/^#/, '')).filter(Boolean);
  return [...new Set(all)];
}

/** @param {{ path: string, basename: string, fm?: any }} note */
function getTitleOf(note) {
  const title = note.fm && note.fm.title;
  return typeof title === 'string' && title.trim() ? title.trim() : note.basename;
}

/** @param {any} props @returns {string[]} the front matter tags, then the kind unless a tag is it ("other" is none) */
function getShotTags(props) {
  const tags = getTagsOf(props, '');
  const kind = String(props.kind || '').trim();
  const isNamed = tags.some((tag) => tag.toLowerCase() === kind.toLowerCase());
  return kind && kind.toLowerCase() !== OTHER_KIND && !isNamed ? [...tags, kind.toLowerCase()] : tags;
}

/** @param {string} text @returns {string} a screenshot note's text without its first "## Text" line (the title) */
function getWithoutTitleLine(text) {
  const lines = String(text || '').split(/\r?\n/);
  const heading = lines.findIndex((line) => line.trim() === TEXT_HEADING);
  const first = lines.findIndex((line, index) => heading >= 0 && index > heading && line.trim() !== '');
  return lines.filter((_line, index) => index !== first).join('\n');
}

/** @param {{ fm?: any }} note @param {Record<string, any>} shown what a plain note shows @param {string} text */
function getShotShown(note, shown, text) {
  const taken = String(note.fm.taken || '').trim();
  return {
    ...shown,
    title: shown.title.replace(DATE_PREFIX, '').trim() || shown.title,
    // (the screenshot's first text line is its title: the card line must not say it again)
    line: pickCardLine(getWithoutTitleLine(text), shown.title),
    tags: getShotTags(note.fm),
    ...(TAKEN_STAMP.test(taken) ? { taken } : {})
  };
}

/**
 * A photo or clip (the "Loom photo" / "Loom clip" Shortcuts): the title has no date, the type is its label word, a
 * clip's mp4 (front matter `video`) rides along.
 * @param {{ fm?: any }} note
 * @param {Record<string, any>} shown
 * @param {{ tag: string }} kind
 * @returns {Record<string, any>}
 */
function getMediaShown(note, shown, kind) {
  const video = String(note.fm.video || '').trim();
  const taken = String(note.fm.taken || '').trim();
  const tags = [...shown.tags.filter((/** @type {string} */ tag) => tag !== kind.tag), kind.tag];
  return {
    ...shown,
    isMediaNote: true,
    title: shown.title.replace(DATE_PREFIX, '').trim() || shown.title,
    tags,
    ...(TAKEN_STAMP.test(taken) ? { taken } : {}),
    ...(video ? { video } : {})
  };
}

/**
 * The title of a liked video note: the likes filing names the note by the video's title cut at 60 characters
 * (youtube-link-note.ts), so a name of 59 or 60 characters and no `title:` in the front matter was cut, maybe in the
 * middle of a word: it shows "…" (text that is cut says so). A title the note holds, or a shorter name, stays as is.
 * @param {{ fm?: any }} note
 * @param {string} title
 * @returns {string}
 */
function getTitleWithCutMark(note, title) {
  const isKept = typeof (note.fm && note.fm.title) === 'string' && note.fm.title.trim();
  return !isKept && title.length >= CUT_NAME_LENGTH ? title + '…' : title;
}

/**
 * A liked video: the watch link and the day it was liked ride along, the tag `youtube` is its label word.
 * @param {{ fm?: any }} note
 * @param {Record<string, any>} shown
 * @param {{ tag: string, getLink: (fm: any) => string }} kind
 * @returns {Record<string, any>}
 */
function getYoutubeShown(note, shown, kind) {
  const liked = String(note.fm.liked || '').trim();
  return {
    ...shown,
    title: getTitleWithCutMark(note, shown.title),
    isMediaNote: true,
    tags: [...shown.tags.filter((/** @type {string} */ tag) => tag !== kind.tag), kind.tag],
    watch: kind.getLink(note.fm),
    ...(TAKEN_STAMP.test(liked) ? { liked: liked.slice(0, DAY_LENGTH) } : {})
  };
}

/**
 * A note whose `youtube:` front matter holds a link the user typed. The card shows the video's thumbnail (unless the
 * note embeds a picture of its own) and plays on a tap.
 * @param {{ fm?: any }} note
 * @param {Record<string, any>} shown
 * @param {{ tag: string, getLink: (fm: any) => string, getPicture: (fm: any) => string }} kind
 * @returns {Record<string, any>}
 */
function getTypedVideoShown(note, shown, kind) {
  return {
    ...shown,
    isMediaNote: true,
    pic: shown.pic || kind.getPicture(note.fm),
    tags: [...shown.tags.filter((/** @type {string} */ tag) => tag !== kind.tag), kind.tag],
    watch: kind.getLink(note.fm)
  };
}

/** @param {{ path: string, basename: string, fm?: any }} note @param {string} text @param {boolean} [isTyped]
 * @returns {Record<string, any>} */
function getShownOf(note, text, isTyped) {
  const folders = note.path.split('/');
  const shown = {
    path: note.path,
    folder: folders.length > 1 ? folders[0] : ROOT_FOLDER,
    title: getTitleOf(note),
    line: pickCardLine(text, getTitleOf(note)),
    pic: getFirstPic(String(text || '')),
    tags: getTagsOf(note.fm, text)
  };
  const withNotes = { ...shown, notes: cardNote.getLastNotes(String(text || '')) };
  // (the kinds table, note-kinds.ts: a row with a picture address is the typed link, one with a link the liked video)
  const kind = getNoteKind(note.fm, { isTyped });
  if (kind && kind.getPicture) return getTypedVideoShown(note, withNotes, kind);
  if (kind && kind.getLink) return getYoutubeShown(note, withNotes, kind);
  if (kind) return getMediaShown(note, withNotes, kind);
  return getIsKeptShot(note) ? getShotShown(note, withNotes, text) : withNotes;
}

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobForgotten = {
  id: 'forgotten',
  version: 5,
  by: 'rules',
  fresh: 'live',
  kinds: ['forgotten'],
  wakes: ['day-started', 'note-changed', 'note-renamed', 'note-deleted'],
  cap: 2000,
  capPerNote: 1,
  caps: ['notes-read'],
  reads: (note, conv) => getIsScrollNote(note, conv),
  // one note's finding (none for a skipped note): the runner keeps it per note (contract runNote), run(ctx) joins them
  async runNote(note, ctx) {
    // (the Off Home sets conv.skipTagged: a #loom/never or #done note, or a loom-later date ahead, stays out)
    if (ctx.conv && ctx.conv.skipTagged && getIsSkipped(note, ctx.now)) return [];
    const text = await ctx.read(note.path);
    // (conv.typedVideo: a `youtube:` link typed into the front matter makes a video card)
    const shown = getShownOf(note, text, !!(ctx.conv && ctx.conv.typedVideo));
    const input = { kind: 'forgotten', subject: note.path, note, text, data: shown, now: ctx.now };
    return [makeLoomFinding(loomJobForgotten, input)];
  },
  async run(ctx) {
    const found = [];
    for (const note of ctx.notes) found.push(...(await loomJobForgotten.runNote(note, ctx)));
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobForgotten };
