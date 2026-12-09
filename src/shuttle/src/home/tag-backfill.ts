// caps: none
// Shuttle: the pure logic of the tag backfill (the command "Tag untagged notes"). Folder rules first, then the local
// model for the rest; the user approves every tag before it is written. Nothing here touches a file: the file work is
// tag-backfill-run.ts, the review window is Tapestry's tag-backfill-view.ts. Tested in Node
// (test/home/tag-backfill.test.js).
// DEFAULT_TAG_RULES                 folder -> tag, the list kept in the plugin's settings (tagRules)
// getDefaultTagRules(folders?)      the same list with the Daily, People and Screenshots folders by the folder names
// getCleanTagRules(raw, folders?)   a saved rules list, cleaned; not a list gives the defaults, a list stays as it is
// getTagRulesOf(settings)           the rules in use: the saved list; one still equal to the defaults follows the
//                                   folder names (so changing Daily changes the Daily rule)

// getRuleTags(path, rules)          [tag] of the most specific folder rule that holds the note, else []
// getNormalTags(typed, max?)        tags as Obsidian wants them: lower case, no #, dashes for spaces, no repeats
// getTagPrompt(title, text, known)  { system, user, schema } for the local model
// getModelTags(reply, known)        the model's reply read into at most 3 tags, reusing a known tag for the same word
// getMergedTags(existing, added)    a note's old tags (list or text) plus the added ones, no repeats
const { getFolderNames } = require('../../../bolts/src/folder-names/folder-names.ts');
const { getFoldersOf } = require('../look/folders-settings.ts');

type TagRule = { folder: string; tag: string };

const MAX_MODEL_TAGS = 3;
const MAX_PROMPT_CHARS = 3000;
const MAX_KNOWN_IN_PROMPT = 80;
const TAG_SPLIT = /[\s,]+/;
const TAG_UNSAFE = /[^\p{L}\p{N}_/-]/gu;
const ONLY_DIGITS = /^\d+$/;
const TOP_OF_VAULT = '(top of the vault)';

/** The rules a fresh list starts with: the Daily, People and Screenshots rules follow the folder names. */
function getDefaultTagRules(folders?: unknown): TagRule[] {
  const names = getFolderNames(folders);
  return [
    { folder: names.daily, tag: 'daily' },
    { folder: names.people, tag: 'person' },
    { folder: names.zettels, tag: 'zettel' },
    { folder: 'Learning', tag: 'learning' },
    { folder: 'Decisions', tag: 'decision' },
    { folder: names.screenshots, tag: 'screenshot' }
  ];
}
const DEFAULT_TAG_RULES: TagRule[] = getDefaultTagRules();

/** One word as a tag, or '' when nothing usable is left. */
function getOneTag(word: unknown): string {
  const dashed = String(word ?? '')
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-');
  const tag = dashed.replace(TAG_UNSAFE, '');
  return ONLY_DIGITS.test(tag) ? '' : tag;
}

function getNormalTags(typed: unknown, max?: number): string[] {
  const words = Array.isArray(typed) ? typed : String(typed || '').split(TAG_SPLIT);
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const word of words) {
    const tag = getOneTag(word);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
    if (max && tags.length >= max) break;
  }
  return tags;
}

const getCleanFolder = (folder: unknown): string =>
  String(folder ?? '')
    .trim()
    .replace(/^\/+|\/+$/g, '');

function getCleanTagRules(raw: unknown, folders?: unknown): TagRule[] {
  if (!Array.isArray(raw)) return getDefaultTagRules(folders);
  const rules: TagRule[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const folder = getCleanFolder((entry as TagRule).folder);
    const tag = getOneTag((entry as TagRule).tag);
    if (folder && tag) rules.push({ folder, tag });
  }
  return rules;
}

/** The rules in use for these settings: the saved list; an untouched default list follows the folder names. */
function getTagRulesOf(settings: any): TagRule[] {
  const saved = getCleanTagRules(settings && settings.tagRules);
  const isUntouched = JSON.stringify(saved) === JSON.stringify(DEFAULT_TAG_RULES);
  return isUntouched ? getDefaultTagRules(getFoldersOf(settings)) : saved;
}

function getRuleTags(path: string, rules: TagRule[]): string[] {
  const lower = String(path).toLowerCase();
  let best: TagRule | null = null;
  for (const rule of rules) {
    const folder = rule.folder.toLowerCase();
    if (!lower.startsWith(folder + '/')) continue;
    if (!best || folder.length > best.folder.length) best = { ...rule, folder };
  }
  return best ? [best.tag] : [];
}

function getTagPrompt(title: string, text: string, known: string[]) {
  const names = known.slice(0, MAX_KNOWN_IN_PROMPT).join(', ');
  const system =
    'You tag notes. Give one to three short lower-case tags that say what the note is about (1 to 3, never more). ' +
    (names
      ? `Tags that already exist in the vault: ${names}. Reuse one only when it really describes THIS note ` +
        '(this avoids near-duplicates such as "recipe" and "recipes"); otherwise use a short new tag. '
      : '') +
    'Use single words or words joined with a dash. Answer as JSON: {"tags": ["..."]}.';
  const user = `Title: ${title}\n\n${String(text).slice(0, MAX_PROMPT_CHARS)}`;
  const schema = {
    type: 'object',
    properties: { tags: { type: 'array', items: { type: 'string' }, maxItems: MAX_MODEL_TAGS } },
    required: ['tags']
  };
  return { system, user, schema };
}

/** The same word however it is spelled: case, dashes and a trailing s do not count. */
const getTagKey = (tag: string): string => tag.toLowerCase().replace(/[-_]/g, '').replace(/s$/, '');

function getModelTags(reply: any, known: string[]): string[] {
  const raw = reply && !Array.isArray(reply) && typeof reply === 'object' ? reply.tags : reply;
  if (!Array.isArray(raw) && typeof raw !== 'string') return [];
  const byKey = new Map<string, string>();
  for (const name of known) if (!byKey.has(getTagKey(name))) byKey.set(getTagKey(name), name);
  const chosen: string[] = [];
  for (const tag of getNormalTags(raw)) {
    const reused = byKey.get(getTagKey(tag)) || tag;
    if (!chosen.some((other) => other.toLowerCase() === reused.toLowerCase())) chosen.push(reused);
    if (chosen.length >= MAX_MODEL_TAGS) break;
  }
  return chosen;
}

function getMergedTags(existing: unknown, added: string[]): string[] {
  const old = (Array.isArray(existing) ? existing : String(existing || '').split(TAG_SPLIT))
    .map((tag) => String(tag).trim().replace(/^#+/, ''))
    .filter(Boolean);
  const merged: string[] = [];
  for (const tag of [...old, ...added]) {
    if (!merged.some((other) => other.toLowerCase() === tag.toLowerCase())) merged.push(tag);
  }
  return merged;
}

if (typeof module !== 'undefined')
  module.exports = {
    DEFAULT_TAG_RULES,
    getDefaultTagRules,
    getTagRulesOf,
    TOP_OF_VAULT,
    getCleanTagRules,
    getRuleTags,
    getNormalTags,
    getTagPrompt,
    getModelTags,
    getMergedTags
  };
