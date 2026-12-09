// caps: none
// Bolts (pure): how a long note is cut into atomic notes, shared by the job `sort-split` (what to propose) and
// applySortProposal (what Accept writes), so both cut the note the same way.
// getSplitIsAllowed(note, conv) -> bool    only a typed note nobody else made: not a hub (project, person), not one the
//                                          engine made (type source, tag zettel or source, `source_note`), not one a
//                                          split made (`split_from`), not an unsorted capture.
// getSplitParts(text) gives the titles and bodies of the second-level sections in order (a heading inside a code
// fence is not one); the text before the first section stays in the original.
// getSplitPaths(parts, path, taken) -> [path]    beside the original; a title already used as a note name gets the
//                                          original's name added, then a number.
// getSplitNoteText(part, originalName) -> text    the new note: front matter with the way back, the section, a link.
// kit requires (dev/tools/to-modules.js)
const { getSortBody, getSortTypeIsFree } = require('../sort-rules/sort-rules.js');

const TITLE_REACH = 80;
const SECTION = /^##\s+(.+?)\s*#*\s*$/;
const FENCE = /^\s*(```|~~~)/;
// (names Windows will not make a file of)
const RESERVED_NAME = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
const ENGINE_TYPES = ['source'];
const ENGINE_TAGS = ['zettel', 'source'];

/** @param {any} value @returns {string[]} */
const getListed = (value) =>
  (Array.isArray(value) ? value : value ? [value] : []).map((one) => String(one).trim().toLowerCase());

/** @param {any} note @param {any} conv */
function getSplitIsAllowed(note, conv) {
  const meta = note.fm || {};
  if (getSortTypeIsFree(meta)) return false;
  const typed = String(meta.type).trim().toLowerCase();
  if ([conv.project.type, conv.person.type, ...ENGINE_TYPES].includes(typed)) return false;
  if (getListed(meta.tags).some((tag) => ENGINE_TAGS.includes(tag))) return false;
  if (getListed(meta.cssclasses).includes('zettel')) return false;
  return !meta.source_note && !meta.split_from;
}

/** @param {string} title @returns {string} a title safe to use as a file name */
function getSplitFileTitle(title) {
  const cleaned = title
    .replace(/[\\/:*?"<>|#^[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TITLE_REACH)
    .replace(/[. ]+$/, '');
  return RESERVED_NAME.test(cleaned) ? '' : cleaned;
}

/** @param {string} text @returns {{ title: string, body: string }[]} */
function getSplitParts(text) {
  const parts = [];
  let isInFence = false;
  for (const line of getSortBody(text).split(/\r?\n/)) {
    if (FENCE.test(line)) isInFence = !isInFence;
    const heading = isInFence ? null : SECTION.exec(line);
    if (heading) parts.push({ title: getSplitFileTitle(heading[1]), lines: [] });
    else if (parts.length) parts[parts.length - 1].lines.push(line);
  }
  return parts
    .map((part) => ({ title: part.title, body: part.lines.join('\n').trim() }))
    .filter((part) => part.title && part.body);
}

/** @param {{ title: string }[]} parts @param {string} path @param {Set<string>} taken lower-case note names in use */
function getSplitPaths(parts, path, taken) {
  const folder = path.slice(0, path.lastIndexOf('/') + 1);
  const ownName = path.replace(/^.*\//, '').replace(/\.md$/i, '');
  const used = new Set(taken);
  return parts.map((part) => {
    let name = part.title;
    if (used.has(name.toLowerCase())) name = `${part.title} (${ownName})`;
    for (let number = 2; used.has(name.toLowerCase()); number++) name = `${part.title} (${ownName}) ${number}`;
    used.add(name.toLowerCase());
    return folder + name + '.md';
  });
}

/** @param {{ title: string, body: string }} part @param {string} originalName */
function getSplitNoteText(part, originalName) {
  return (
    `---\ntype: note\nsplit_from: "[[${originalName}]]"\n---\n# ${part.title}\n\n${part.body}\n\n` +
    `Split from [[${originalName}]].\n`
  );
}

if (typeof module !== 'undefined')
  module.exports = { getSplitIsAllowed, getSplitNoteText, getSplitParts, getSplitPaths };
