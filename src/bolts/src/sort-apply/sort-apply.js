// caps: none
// Bolts (pure): what Accept writes for a "Sort this note?" card. The jobs `sort-classify` and `sort-label` both apply
// through here, so it does not matter which finding the command names first.
// getSortMerged(findings) -> { add: { key: value }, why: [text], guess: bool }    label before classify, first wins.
// addSortFrontmatter(text, add) -> text    adds the missing lines before the closing fence (or makes the block); a
//                                          filled key is never overwritten; the capture type is replaced in place.
// applySortProposal(cmd, ctx) -> { writes: [{ path, before?, after }], said?, error? }    ctx.findings = the card's
//   findings; a note that changed since the proposal was made is refused (error), one with nothing to add says so. A
//   list value (people) is added to the note's list, none twice. A finding with data.split adds one new note (no
//   `before`) for each part, linking back to the original, which is not written by the split.
// kit requires (dev/tools/to-modules.js)
const { loomHash } = require('../hash/hash.ts');
const { getSentences } = require('../sentence-split/sentence-split.js');
const { getSortFence } = require('../sort-rules/sort-rules.js');
const { getSplitNoteText, getSplitParts } = require('../sort-split-parts/sort-split-parts.js');
const SORT_KEY_ORDER = ['type', 'date', 'time', 'project'];
const SORT_PLACEHOLDER = { type: 'capture' };

/** @param {any[]} findings @returns {any[]} label findings first (they hold the fuller proposal) */
function getSortOrdered(findings) {
  const rank = (finding) => (finding.job === 'sort-label' ? 0 : 1);
  return findings.slice().sort((first, second) => rank(first) - rank(second));
}

/** @param {string[]} keys */
function getSortKeysInOrder(keys) {
  const known = SORT_KEY_ORDER.filter((key) => keys.includes(key));
  return [...known, ...keys.filter((key) => !SORT_KEY_ORDER.includes(key))];
}

/** @param {any[]} ordered @returns {string[]} each reason sentence once, in order */
function getSortWhy(ordered) {
  const why = [];
  for (const finding of ordered)
    for (const sentence of getSentences(String((finding.data && finding.data.why) || '')))
      if (sentence && !why.includes(sentence)) why.push(sentence);
  return why;
}

/** @param {any[]} findings @returns {{ add: Record<string, string>, why: string[], guess: boolean }} */
function getSortMerged(findings) {
  const sourceOf = {};
  const ordered = getSortOrdered(findings || []);
  for (const finding of ordered) {
    const proposed = (finding.data && finding.data.add) || {};
    for (const key of Object.keys(proposed)) if (!(key in sourceOf)) sourceOf[key] = finding;
  }
  const why = getSortWhy(ordered);
  const add = {};
  for (const key of getSortKeysInOrder(Object.keys(sourceOf))) add[key] = sourceOf[key].data.add[key];
  const isGuess = Object.values(sourceOf).some((finding) => !!finding.guess);
  return { add, why, guess: isGuess };
}

/** @param {string} value */
const getSortYamlValue = (value) => (/[[\]:#]/.test(String(value)) ? `"${value}"` : String(value));

/** @param {string[]} lines @param {string} key @returns {{ kind: 'new' | 'replace' | 'keep', index: number }} */
function getSortLineAction(lines, key) {
  const index = lines.findIndex((line) => line.startsWith(key + ':'));
  if (index < 0) return { kind: 'new', index };
  const current = lines[index].slice(key.length + 1).trim();
  const isListed = current === '' && /^\s+-/.test(lines[index + 1] || '');
  const spelled = current.replace(/^[[\s"']+|[\]\s"']+$/g, '').toLowerCase();
  const isFree = !isListed && (spelled === '' || spelled === SORT_PLACEHOLDER[key]);
  return { kind: isFree ? 'replace' : 'keep', index };
}

/** @param {string} item the text of one list item, with or without its quotes */
const getSortItemName = (item) =>
  item
    .replace(/^[\s"']+|[\s"']+$/g, '')
    .replace(/^\[\[|\]\]$/g, '')
    .replace(/\|.*$/, '')
    .toLowerCase();

/** @param {string} item */
const getSortQuoted = (item) => `"${item.replace(/^[\s"']+|[\s"']+$/g, '')}"`;

/** @param {string[]} lines @param {number} start @returns {number} the line after the last `- item` under start */
function getSortListEnd(lines, start) {
  let end = start + 1;
  while (end < lines.length && /^\s*-(\s|$)/.test(lines[end])) end++;
  return end;
}

/** @param {string[]} items @param {string[]} existing @returns {string[]} the items no entry of existing has */
function getSortNewItems(items, existing) {
  const have = existing.map(getSortItemName);
  return items.filter((item) => !have.includes(getSortItemName(item)));
}

/** @param {string[]} items @param {string} [indent] @returns {string[]} one block list line for each item */
const getSortListLines = (items, indent = '  ') => items.map((item) => `${indent}- ${getSortQuoted(item)}`);

/** @param {string} current the text after `key:` @returns {string[] | null} the items of an inline list, else null */
function getSortInlineItems(current) {
  if (!current.startsWith('[') || !current.endsWith(']')) return null;
  const inner = current.slice(1, -1);
  return Array.from(inner.matchAll(/"([^"]*)"|'([^']*)'|([^,\s][^,]*)/g), (one) => (one[1] ?? one[2] ?? one[3]).trim());
}

/** @param {string[]} lines the front matter lines @param {string} key @param {string[]} items @returns {string[]} */
function addSortList(lines, key, items) {
  const index = lines.findIndex((line) => line.startsWith(key + ':'));
  if (index < 0) return [...lines, key + ':', ...getSortListLines(items)];
  const current = lines[index].slice(key.length + 1).trim();
  const inline = getSortInlineItems(current);
  const before = lines.slice(0, index);
  if (inline) {
    const joined = [...inline, ...getSortNewItems(items, inline)].map(getSortQuoted).join(', ');
    return [...before, `${key}: [${joined}]`, ...lines.slice(index + 1)];
  }
  if (current !== '' && !/^(null|~)$/i.test(current)) {
    const kept = [key + ':', ...getSortListLines([current, ...getSortNewItems(items, [current])])];
    return [...before, ...kept, ...lines.slice(index + 1)];
  }
  const end = getSortListEnd(lines, index);
  const listed = lines.slice(index + 1, end).map((line) => line.replace(/^\s*-\s*/, ''));
  const indent = end > index + 1 ? /^\s*/.exec(lines[index + 1])[0] : '  ';
  const added = getSortListLines(getSortNewItems(items, listed), indent);
  return [...before, key + ':', ...lines.slice(index + 1, end), ...added, ...lines.slice(end)];
}

/** @param {string} text @param {Record<string, string | string[]>} add a list value is added to the note's list */
function addSortFrontmatter(text, add) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const fence = getSortFence(text);
  const bom = fence ? fence.bom : text.startsWith('\uFEFF') ? '\uFEFF' : '';
  let lines = fence && fence.inner !== '' ? fence.inner.split(/\r?\n/) : [];
  for (const key of Object.keys(add)) {
    if (Array.isArray(add[key])) {
      lines = addSortList(lines, key, add[key]);
      continue;
    }
    const line = `${key}: ${getSortYamlValue(add[key])}`;
    const action = getSortLineAction(lines, key);
    if (action.kind === 'new') lines.push(line);
    else if (action.kind === 'replace') lines[action.index] = line;
  }
  const block = '---' + eol + lines.join(eol) + eol + '---';
  if (!fence) return bom + block + eol + text.slice(bom.length);
  return bom + block + text.slice(bom.length + fence.whole.length);
}

/** @param {string} path */
const getSortNameOf = (path) => path.replace(/^.*\//, '').replace(/\.md$/i, '');

/** @param {any[]} findings @param {string} path @param {string} before
 * @returns {{ writes: any[] } | { error: string }} one new note for each part the card proposed to split off */
function getSortSplitWrites(findings, path, before) {
  const proposed = findings.find((finding) => finding.data && finding.data.split);
  if (!proposed) return { writes: [] };
  const planned = proposed.data.split.parts;
  const parts = getSplitParts(before);
  const isSame = parts.length === planned.length && parts.every((part, index) => part.title === planned[index].title);
  if (!isSame) return { error: 'The note changed since this was proposed. Run the sort check again.' };
  const name = getSortNameOf(path);
  return { writes: parts.map((part, index) => ({ path: planned[index].path, after: getSplitNoteText(part, name) })) };
}

/** @param {any} cmd @param {{ read(path: string): Promise<string>, findings?: any[] }} ctx */
async function applySortProposal(cmd, ctx) {
  const findings = (ctx.findings || []).filter((finding) => finding.kind === 'sort-proposal');
  if (!findings.length) return { writes: [] };
  const path = findings[0].subject;
  const before = await ctx.read(path);
  const hashes = findings.map((finding) => finding.sources && finding.sources[0] && finding.sources[0].hash);
  if (hashes.some((hash) => hash && hash !== loomHash(before)))
    return { writes: [], error: 'The note changed since this was proposed. Run the sort check again.' };
  const after = addSortFrontmatter(before, getSortMerged(findings).add);
  const split = getSortSplitWrites(findings, path, before);
  if ('error' in split) return { writes: [], error: split.error };
  const writes = after === before ? split.writes : [{ path, before, after }, ...split.writes];
  if (!writes.length) return { writes: [], said: 'There was nothing to change in that note.' };
  return { writes, said: split.writes.length ? 'Split.' : 'Sorted.' };
}

if (typeof module !== 'undefined')
  module.exports = { addSortFrontmatter, applySortProposal, getSortMerged, getSortOrdered };
