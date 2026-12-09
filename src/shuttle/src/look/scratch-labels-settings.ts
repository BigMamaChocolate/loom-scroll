// caps: none
// Shuttle: the `scratchLabels` setting (data.json key scratchLabels): the label names of the Scratch page, in order.
// Default Todo, Buy, Idea, Later; "Todo" is the one that makes a checkbox. A label is saved as a tag (its name in lower
// case, words joined by a dash).
//   getCleanScratchLabels(raw) -> the names: trimmed, text only, one per tag, at most eight, each cut to 24 letters;
//                                 nothing usable means the defaults
//   getLabelTags(names)        -> the tags
//   getLabelChoices(names)     -> [{ tag, name, slot }]: slot 1 to 4 picks the label's colour (the list cycles them)
// Tested in Node: test/look/scratch-labels-settings.test.js
const { DEFAULT_LABEL_NAMES, toTag } = require('../../../bolts/src/scratch-page/scratch-label.js');

type LabelChoice = { tag: string; name: string; slot: number };

const MOST_LABELS = 8;
const MOST_NAME_LENGTH = 24;
const COLOUR_SLOTS = 4;

/** @returns the label names to use for a saved value */
function getCleanScratchLabels(raw: unknown): string[] {
  const names: string[] = [];
  const tags = new Set<string>();
  for (const entry of Array.isArray(raw) ? raw : []) {
    const name = typeof entry === 'string' ? entry.trim().slice(0, MOST_NAME_LENGTH).trim() : '';
    const tag = toTag(name);
    if (!tag || tags.has(tag) || names.length >= MOST_LABELS) continue;
    tags.add(tag);
    names.push(name);
  }
  return names.length ? names : [...DEFAULT_LABEL_NAMES];
}

/** @returns the tag of each name */
function getLabelTags(names: string[]): string[] {
  return names.map(toTag);
}

/** @returns each name with its tag and colour slot */
function getLabelChoices(names: string[]): LabelChoice[] {
  return names.map((name, index) => ({ tag: toTag(name), name, slot: (index % COLOUR_SLOTS) + 1 }));
}

if (typeof module !== 'undefined') module.exports = { getCleanScratchLabels, getLabelTags, getLabelChoices };
