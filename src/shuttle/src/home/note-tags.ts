// caps: notes-read
// Shuttle: the tags of a note as Obsidian's file cache holds them, for tags as accounts.
//   getCacheTags(cache) -> the front matter tags, then the inline ones (cache.tags), lower case, no #, no repeats.
//   getSeenTagsOf(app) -> every tag any note of the vault has, once each, A to Z (the Tags table in Settings offers
//   them). Reads only the metadata cache, never a note's text.
// Tested in Node: shuttle/test/home/note-tags.test.js.

const { getCleanTag } = require('./tag-accounts.ts');

const SPLIT = /[\s,]+/;

/** @param {any} cache an Obsidian CachedMetadata (or null) @returns {string[]} */
function getCacheTags(cache: any): string[] {
  const listed = cache && cache.frontmatter ? cache.frontmatter.tags : undefined;
  const front: unknown[] = Array.isArray(listed) ? listed : typeof listed === 'string' ? listed.split(SPLIT) : [];
  const inline: unknown[] =
    cache && Array.isArray(cache.tags) ? cache.tags.map((found: any) => found && found.tag) : [];
  const all: string[] = [...front, ...inline].map((tag) => getCleanTag(tag));
  return [...new Set(all.filter(Boolean))];
}

/** @param {any} app the Obsidian app (vault + metadataCache) @returns {string[]} */
function getSeenTagsOf(app: any): string[] {
  const cache = app && app.metadataCache;
  if (!cache || !cache.getFileCache) return [];
  const seen = new Set<string>();
  for (const file of app.vault.getMarkdownFiles())
    for (const tag of getCacheTags(cache.getFileCache(file))) seen.add(tag);
  return [...seen].sort();
}

if (typeof module !== 'undefined') module.exports = { getCacheTags, getSeenTagsOf };
