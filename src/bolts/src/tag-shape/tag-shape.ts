// caps: none
// Bolts (pure): the one tag shape every filed note carries: `kind`, `topics`, `tags-by` (and `source`). Tags are
// lower-cased; the kind words (music, idea, quote, to-do...) say what a note IS, so they are never topics.
// getCleanTags(list) -> the tags lower-cased, trimmed, without #, spaces as dashes, no repeats ([] for a non-list)
// getTopicsOf(tags) -> the clean tags without the kind words (the screenshot kinds, "other" too)
// getTagsBy(value) -> 'you' | 'model': who chose the tags; anything but 'you' is the model
// getTagShapeLines({ kind, topics, tagsBy, source? }) -> the front matter lines: kind, topics, tags-by, source
// getTagShapeAdded(text, shape) -> the note with those lines before its front matter's closing line; a key the note
//   already has stays as it is; text with no front matter is returned as it is
// Tested in Node (test/tag-shape/tag-shape.test.js).
const { SHOT_KINDS } = require('../guess-screenshot-kind/guess-screenshot-kind.ts');

type TagsBy = 'you' | 'model';
interface TagShape {
  kind: string;
  topics: string[];
  tagsBy: string | undefined;
  source?: string;
}

const FRONT = /^(---\r?\n)([\s\S]*?)(\r?\n---)/;
const KIND_WORDS: string[] = [...SHOT_KINDS, 'other'];

function getCleanTags(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const tags = list
    .map((tag) =>
      String(tag === null || tag === undefined ? '' : tag)
        .trim()
        .replace(/^#/, '')
        .toLowerCase()
    )
    .map((tag) => tag.replace(/\s+/g, '-'))
    .filter(Boolean);
  return [...new Set(tags)];
}

const getTopicsOf = (tags: unknown): string[] => getCleanTags(tags).filter((tag) => !KIND_WORDS.includes(tag));

const getTagsBy = (value: unknown): TagsBy => (value === 'you' ? 'you' : 'model');

function getTagShapeLines(shape: TagShape): string[] {
  const lines = [`kind: ${shape.kind}`, `topics: [${getCleanTags(shape.topics).join(', ')}]`];
  lines.push(`tags-by: ${getTagsBy(shape.tagsBy)}`);
  if (shape.source) lines.push(`source: ${shape.source}`);
  return lines;
}

function getTagShapeAdded(text: string, shape: TagShape): string {
  const found = FRONT.exec(text);
  if (!found) return text;
  const has = (key: string) => new RegExp(`^${key}:`, 'm').test(found[2]);
  const lines = getTagShapeLines(shape).filter((line) => !has(line.slice(0, line.indexOf(':'))));
  if (!lines.length) return text;
  const head = found[1] + found[2] + '\n' + lines.join('\n') + found[3];
  return head + text.slice(found[0].length);
}

if (typeof module !== 'undefined')
  module.exports = { getCleanTags, getTopicsOf, getTagsBy, getTagShapeLines, getTagShapeAdded };
