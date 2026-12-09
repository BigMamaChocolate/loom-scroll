// caps: none
// Bolts (pure): the note edits behind an AI-Off Home card's It's done / Later / Never buttons.
// getEditPlan(how, cardTag, tomorrow) -> what the button changes: done = { remove: cardTag, add: 'done' }, never =
//   { add: 'loom/never' }, later = { later: tomorrow } (the front matter `loom-later` day)
// getTagsEdited(tags, { remove?, add? }) -> the tag list (front matter `tags`, a list or one text) without the removed
//   tag and with the added one once; no #, lower case
// getInlineTagRemoved(text, tag) -> the note text without the inline #tag (a longer tag such as #loopy stays; a line of
//   only that tag goes with its line break)
// Tested in Node (test/tag-edit/tag-edit.test.js).

const { getFrontMatter } = require('../note-text/note-text.ts');

type Plan = { remove?: string; add?: string; later?: string };

const getClean = (tag: unknown): string =>
  String(tag ?? '')
    .trim()
    .replace(/^#+/, '')
    .toLowerCase();
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

function getEditPlan(how: string, cardTag: string, tomorrow: string): Plan {
  if (how === 'done') return { remove: cardTag, add: 'done' };
  if (how === 'never') return { add: 'loom/never' };
  return { later: tomorrow };
}

function getTagsEdited(tags: unknown, edit: { remove?: string; add?: string }): string[] {
  const list = (Array.isArray(tags) ? tags : typeof tags === 'string' ? tags.split(/[\s,]+/) : [])
    .map(getClean)
    .filter(Boolean);
  const kept = list.filter((tag) => tag !== getClean(edit.remove));
  const add = getClean(edit.add);
  return add && !kept.includes(add) ? [...kept, add] : kept;
}

// Front matter, fenced blocks, backtick spans and link targets are swapped for placeholders while the tag goes
const PROTECTED = [
  /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n[ \t]*\1[ \t]*(?=\r?\n|(?![\s\S]))|(?![\s\S]))/gm,
  /(`+)(?!`)[^\n]*?[^`\n]\1(?!`)/g,
  /\[\[[^\]\n]*\]\]|\]\([^)\n]*\)/g
];

function getInlineTagRemoved(text: string, tag: string): string {
  const name = escape(getClean(tag));
  const alone = new RegExp(`^[ \\t]*#${name}(?![\\w/-])[ \\t]*\\r?\\n`, 'gm');
  const first = new RegExp(`^#${name}(?![\\w/-])[ \\t]*`, 'gm');
  const inline = new RegExp(`[ \\t]+#${name}(?![\\w/-])`, 'g');
  const remove = (from: string): string => from.replace(alone, '').replace(first, '').replace(inline, '');
  if (text.includes('\u0000')) return remove(text);
  const kept: string[] = [];
  const hide = (part: string): string => `\u0000${kept.push(part) - 1}\u0000`;
  const front = getFrontMatter(text, 'tags');
  const unfronted = front ? hide(front.block) + front.body : text;
  let restored = remove(PROTECTED.reduce((out, pattern) => out.replace(pattern, hide), unfronted));
  while (restored.includes('\u0000')) restored = restored.replace(/\u0000(\d+)\u0000/g, (_all, i) => kept[Number(i)]);
  return restored;
}

if (typeof module !== 'undefined') module.exports = { getEditPlan, getTagsEdited, getInlineTagRemoved };
