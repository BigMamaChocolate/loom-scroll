// caps: none
// Tapestry (view): Home, the phone's topic filter: the topics. A topic is a tag of the notes the feed cards stand for
// (the same `leanTags` the card language reads: home-card-language.ts). Only a tag that at least one card carries is a
// topic, each once, in alphabetical order.
//   getTagKey(tag) -> the tag without "#", in lower case ('' for anything that is not a tag)
//   getTopicLabel(key) -> the words in the list ("food" -> "Food")
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tag-topics.test.js.

type TaggedCard = { leanTags?: string[] };

/** A tag's key: no "#", no spaces round it, lower case. */
function getTagKey(tag: unknown): string {
  return typeof tag === 'string'
    ? tag
        .replace(/^\s*#?/, '')
        .trim()
        .toLowerCase()
    : '';
}

/** The words of a topic in the list: its key with a capital first letter. */
function getTopicLabel(key: string): string {
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/** How many cards carry each tag (a tag twice on one card counts once). */
function getTagCounts(cards: TaggedCard[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const card of cards)
    for (const key of new Set((card.leanTags || []).map((tag) => getTagKey(tag)).filter(Boolean)))
      counts[key] = (counts[key] || 0) + 1;
  return counts;
}

if (typeof module !== 'undefined') module.exports = { getTagKey, getTopicLabel, getTagCounts };
