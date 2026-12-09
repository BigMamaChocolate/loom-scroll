// caps: none
// Shuttle: the topics the phone Home filter offers. The tide scroll loads lazily, so its cards cannot name every topic
// when the list opens; the notes behind the `forgotten` findings can: they are the very notes the scroll deals (the
// forgotten mapper's own filter: a note with a muted tag never makes a card). Pure; tested in Node:
// shuttle/test/home/tide-topics.test.js.
//   getTideTopics(findings, tagAccounts) -> { tag: how many of those notes carry it } (lower case, no "#")
const { getCleanTag, isTagShown } = require('./tag-accounts.ts');

/** The tags of the notes the tide scroll can deal, each with its note count; `tagAccounts` is settings.tagAccounts. */
function getTideTopics(findings: any[], tagAccounts: unknown): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const found of findings) {
    const tags: unknown[] = found && found.data && Array.isArray(found.data.tags) ? found.data.tags : [];
    if (!isTagShown(tags, tagAccounts as any, 'back')) continue;
    const own = new Set(tags.map((tag) => getCleanTag(tag)).filter(Boolean));
    for (const tag of own) counts[tag] = (counts[tag] || 0) + 1;
  }
  return counts;
}

if (typeof module !== 'undefined') module.exports = { getTideTopics };
