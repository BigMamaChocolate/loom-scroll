// caps: none
// Bolts (pure): cleaning what a model returns and what a note carries. Ports clean_prose, one_line, clean_title,
// clean_aliases, topics_of and TYPE_TAGS of dev/engine/zk.py. Model output must not smuggle in links or headings:
// links are added by code only.
// cleanProse(text), toOneLine(text), cleanTitle(title), cleanAliases(title, aliases, limit = 5), getTopicsOf(meta),
// TYPE_TAGS (the tags that say what a note IS, never carried as topics)
// Tested in Node (test/atomic-note-format/clean-text.test.js).
const {
  PY_SPACE_CLASS,
  stripSpace,
  stripChars,
  stripStart,
  takeChars,
  countChars,
  splitWords
} = require('./py-text.ts');
const { toList } = require('./front-matter.ts');

const SPACE_RUNS = new RegExp(`${PY_SPACE_CLASS}+`, 'g');
const WIKILINK_TEXT = /\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g;
const HEADING_MARKS = new RegExp(`^${PY_SPACE_CLASS}*#+${PY_SPACE_CLASS}*`);
const BLANK_RUNS = /\n{3,}/g;
const ALIAS_BAD_CHARACTERS = /[[\]|#^\x00-\x1f]/g;
// Tags that say what a note IS, not what it is about. The kind words are the plugin's screenshot kinds
// (bolts/src/guess-screenshot-kind): keep the two lists the same.
const TYPE_TAGS = new Set([
  'zettel',
  'source',
  'quote',
  'project',
  'person',
  'to-do',
  'event',
  'idea',
  'music',
  'other'
]);
const TITLE_LENGTH = 120;
const ALIAS_LENGTH = 40;
const ALIAS_WORDS = 5;
const ALIAS_LIMIT = 5;

function cleanProse(text: unknown): string {
  const withoutLinks = String(text).replace(
    WIKILINK_TEXT,
    (whole: string, target: string, shown?: string) => shown || target
  );
  const lines = withoutLinks
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(HEADING_MARKS, ''));
  const noRules = lines.map((line) => (stripSpace(line) === '---' ? '' : line));
  return stripSpace(noRules.join('\n').replace(BLANK_RUNS, '\n\n'));
}

function toOneLine(text: unknown): string {
  return stripSpace(cleanProse(text).replace(SPACE_RUNS, ' '));
}

function cleanTitle(title: unknown): string {
  const spaced = cleanProse(title).replace(SPACE_RUNS, ' ');
  return takeChars(stripChars(spaced, ' ."\'`*_'), TITLE_LENGTH);
}

function cleanAliases(title: string, aliases: unknown, limit: number = ALIAS_LIMIT): string[] {
  const seen = new Set([title.toLowerCase()]);
  const kept: string[] = [];
  for (const raw of toList(aliases)) {
    const alias = stripChars(raw.replace(ALIAS_BAD_CHARACTERS, ' ').replace(SPACE_RUNS, ' '), ' ."\'');
    if (!alias || seen.has(alias.toLowerCase())) continue;
    if (countChars(alias) > ALIAS_LENGTH || splitWords(alias).length > ALIAS_WORDS) continue;
    seen.add(alias.toLowerCase());
    kept.push(alias);
  }
  return kept.slice(0, limit);
}

/** The topics in a note's properties (`topics`, then `tags`): lower case, no #, no repeats, no type tags. */
function getTopicsOf(meta: Record<string, unknown>): string[] {
  const topics: string[] = [];
  for (const key of ['topics', 'tags']) {
    for (const tag of toList(meta[key])) {
      const word = stripSpace(stripStart(stripSpace(tag), '#'))
        .toLowerCase()
        .replace(SPACE_RUNS, '-');
      if (word && !TYPE_TAGS.has(word) && !topics.includes(word)) topics.push(word);
    }
  }
  return topics;
}

if (typeof module !== 'undefined') {
  module.exports = { cleanProse, toOneLine, cleanTitle, cleanAliases, getTopicsOf, TYPE_TAGS };
}
