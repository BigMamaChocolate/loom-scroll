// caps: none
// Shuttle (view-model) rule: the small label above a note card on Home's endless scroll. It comes from the note's tags,
// not its folder ("Zettels" says nothing).
//   getScrollLabel(tags, folder, title?) -> the label text, or '' when the card shows none.
// The rule: leave out workflow tags (SCROLL_LABEL_SKIP) and a tag that is just the folder name; put the most specific
// tag first (the most `/` parts; ties keep the note's order); show the last part as plain words (`music/songs` ->
// "Songs", `logic-fallacy` -> "Logic fallacy"); up to two tags joined with " · " while the label stays short. No useful
// tag: the folder name, unless it is a generic one (GENERIC_FOLDERS); else ''.
// Pure: no Obsidian, no DOM. Tested in Node: shuttle/test/maps/scroll-label.test.js.

/** Tags that say how a note is handled, not what it is about (a name ending in `/*` skips everything under it). */
const SCROLL_LABEL_SKIP = ['zettel', 'zettels', 'note', 'notes', 'inbox', 'todo', 'draft', 'status', 'status/*'];
/** Folders whose name says nothing about the note (lower case). */
const GENERIC_FOLDERS = ['zettels', 'notes', 'inbox'];

const MAX_TAGS = 2;
const MAX_CHARS = 28; // (a second tag is added only while the whole label fits one kicker line)
const SEPARATOR = ' · ';

const getKey = (text: string): string => text.toLowerCase().replace(/[\s_-]+/g, '');

function getIsSkipped(tag: string): boolean {
  return SCROLL_LABEL_SKIP.some((entry) => (entry.endsWith('/*') ? tag.startsWith(entry.slice(0, -1)) : tag === entry));
}

/** The last part of a tag as plain words, first letter capital. */
function getWords(tag: string): string {
  const words = tag.split('/').pop()!.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function getScrollLabel(tags: unknown, folder: unknown, title?: unknown): string {
  const folderName = getTrimmed(folder);
  const folderKey = getKey(folderName);
  // (a label that says what the title says is left out: the note "Ideas" tagged #ideas shows no label)
  const titleKey = getKey(getTrimmed(title));
  const clean = (Array.isArray(tags) ? tags : [])
    .map((tag) => String(tag).trim().replace(/^#/, '').toLowerCase())
    .filter((tag) => tag && !getIsSkipped(tag) && getKey(tag) !== folderKey && getKey(getWords(tag)) !== titleKey);
  const getDepth = (tag: string) => tag.split('/').length;
  const ranked = clean
    .map((tag, order) => ({ tag, order }))
    .sort((first, second) => getDepth(second.tag) - getDepth(first.tag) || first.order - second.order);
  const words: string[] = [];
  for (const { tag } of ranked) {
    const text = getWords(tag);
    if (!text || words.some((each) => getKey(each) === getKey(text))) continue;
    const joined = [...words, text].join(SEPARATOR);
    if (words.length && joined.length > MAX_CHARS) break;
    words.push(text);
    if (words.length >= MAX_TAGS) break;
  }
  if (words.length) return words.join(SEPARATOR);
  return getIsFolderUsable(folderName, titleKey) ? folderName : '';
}

/** A folder is a label when it says something (not generic) and is not the title's own words. */
const getIsFolderUsable = (folderName: string, titleKey: string): boolean =>
  !!folderName && !GENERIC_FOLDERS.includes(folderName.toLowerCase()) && getKey(folderName) !== titleKey;

const getTrimmed = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

if (typeof module !== 'undefined')
  module.exports = { getScrollLabel, SCROLL_LABEL_SKIP, GENERIC_FOLDERS, getIsSkipped, getWords };
