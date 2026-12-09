// caps: none
// Bolts (pure): a note's front matter (the --- block at the top) and the small readers on it. Ports split_frontmatter,
// join_frontmatter, as_list, note_aliases and link_targets of dev/engine/zk.py.
// splitFrontMatter(text) -> {meta, body, raw, ok}; raw is the block as written, so raw + body is the text again, and
//   ok is false (meta {}) when the YAML cannot be read: leave such a block exactly as it is
// joinFrontMatter(meta, body) -> "---\n<yaml>\n---\n<body>"
// toList(value) -> a list of trimmed strings from a list or a comma-separated string
// getNoteAliases(meta) -> the aliases and alias entries ; getLinkTargets(body) -> note names the wikilinks point at
// Tested in Node (test/atomic-note-format/front-matter.test.js).
const { parseYamlMapping } = require('./yaml-parse.ts');
const { dumpYamlMapping } = require('./yaml-dump.ts');
const { stripSpace } = require('./py-text.ts');
const { isYamlDate, isYamlDateTime } = require('./yaml-value.ts');
const { getFrontMatter } = require('../note-text/note-text.ts');

const FENCE_STYLE = 'python';
const WIKILINK = /\[\[([^\]|#^]+)(?:[#^][^\]|]*)?(?:\|[^\]]*)?\]\]/g;

const MD_EXTENSION = '.md';

type YamlMeta = Record<string, unknown>;

function splitFrontMatter(text: string): { meta: YamlMeta; body: string; raw: string; isOk: boolean } {
  const front = getFrontMatter(text, FENCE_STYLE);
  if (!front) return { meta: {}, body: text, raw: '', isOk: true };
  const parsed = parseYamlMapping(front.inner);
  return { meta: parsed.meta, body: front.body, raw: front.block, isOk: parsed.isOk };
}

function joinFrontMatter(meta: YamlMeta, body: string): string {
  return `---\n${stripSpace(dumpYamlMapping(meta))}\n---\n${body}`;
}

/** Python's str(value) for the kinds of value a note's properties hold. */
function getPythonText(value: unknown): string {
  if (value === true) return 'True';
  if (value === false) return 'False';
  if (isYamlDateTime(value)) return (value as { iso: string }).iso.replace('T', ' ');
  if (isYamlDate(value)) return (value as { iso: string }).iso;
  return String(value);
}

function toList(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (typeof value === 'string')
    return value
      .split(',')
      .map((part) => stripSpace(part))
      .filter(Boolean);
  if (Array.isArray(value)) {
    const texts = value
      .filter((item) => item !== null && item !== undefined)
      .map((item) => stripSpace(getPythonText(item)));
    return texts.filter(Boolean);
  }
  return [getPythonText(value)];
}

function getNoteAliases(meta: YamlMeta): string[] {
  return [...toList(meta.aliases), ...toList(meta.alias)];
}

function getLinkTargets(body: string): string[] {
  const names: string[] = [];
  for (const match of body.matchAll(WIKILINK)) {
    const last = stripSpace(match[1]).replace(/\\/g, '/').split('/').pop() ?? '';
    const name = last.toLowerCase().endsWith(MD_EXTENSION) ? last.slice(0, last.length - MD_EXTENSION.length) : last;
    if (name) names.push(name);
  }
  return names;
}

if (typeof module !== 'undefined') {
  module.exports = { splitFrontMatter, joinFrontMatter, toList, getNoteAliases, getLinkTargets };
}
