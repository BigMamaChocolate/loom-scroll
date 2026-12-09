// caps: none
// Bolts (pure): add to an existing note without rewriting anything that is already there. Ports merge_into of
// dev/engine/zk.py as text in, text out: new aliases go into the front matter (at most 12 in all), new links join
// "## Related", and one dated line goes into "## Log" (the new fact, or "mentioned again" when there is none). A
// note whose front matter cannot be read keeps it exactly as it is. The text is read like zk.py reads a file: no
// byte order mark, line breaks as \n.
// mergeIntoNote({text, title, info, aliases, links, sourceName, date}) -> the new note text (equal to the old when
//   nothing was new)
// Tested in Node (test/atomic-note-format/merge.test.js).
const { splitFrontMatter, joinFrontMatter, getNoteAliases, getLinkTargets } = require('./front-matter.ts');
const { addToSection } = require('./note-text.ts');
const { toOneLine } = require('./clean-text.ts');

const MERGE_ALIAS_LIMIT = 12;

type MergeParts = {
  text: string;
  title: string;
  info: string;
  aliases: string[];
  links: string[];
  sourceName: string;
  date: string;
};

/** A note read the way zk.py's read_text reads it. */
function normaliseNoteText(text: string): string {
  return text.replace(/^﻿/, '').replace(/\r\n/g, '\n');
}

/** The new aliases for the front matter, or null when nothing changes. */
function mergeAliases(meta: Record<string, unknown>, title: string, aliases: string[]): string[] | null {
  const current = getNoteAliases(meta);
  const known = new Set([...current, title].map((alias) => alias.toLowerCase()));
  const room = Math.max(0, MERGE_ALIAS_LIMIT - current.length);
  const added = aliases.filter((alias) => !known.has(alias.toLowerCase())).slice(0, room);
  return added.length ? [...current, ...added] : null;
}

function mergeIntoNote(parts: MergeParts): string {
  const text = normaliseNoteText(parts.text);
  const split = splitFrontMatter(text);
  const { meta, raw } = split;
  let { body } = split;
  let isFrontMatterChanged = false;
  const merged = split.isOk && parts.aliases.length ? mergeAliases(meta, parts.title, parts.aliases) : null;
  if (merged) {
    delete meta.alias;
    meta.aliases = merged;
    isFrontMatterChanged = true;
  }
  const linked = new Set<string>(getLinkTargets(body).map((name: string) => name.toLowerCase()));
  for (const name of parts.links) {
    if (linked.has(name.toLowerCase()) || name.toLowerCase() === parts.title.toLowerCase()) continue;
    body = addToSection(body, { heading: 'Related', before: 'Log' }, `- [[${name}]]`);
    linked.add(name.toLowerCase());
  }
  if (parts.info) {
    body = addToSection(
      body,
      { heading: 'Log' },
      `- ${parts.date} · [[${parts.sourceName}]]: ${toOneLine(parts.info)}`
    );
  } else if (!linked.has(parts.sourceName.toLowerCase())) {
    body = addToSection(body, { heading: 'Log' }, `- ${parts.date} · mentioned again in [[${parts.sourceName}]]`);
  }
  return isFrontMatterChanged ? joinFrontMatter(meta, body) : raw + body;
}

if (typeof module !== 'undefined') module.exports = { mergeIntoNote, normaliseNoteText };
