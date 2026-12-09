// caps: none
// Shuttle (mapping): the Scratch page's typing rules, with no screen in them. What a key does on the cursor line
// (Enter saves the words, Tab / Shift+Tab change the level through the bullet editor's own indent and lift in
// points-edit.ts) and what happens to the words of an old thought that is edited (a change is kept; emptied or
// unchanged words are no edit, so a thought is never emptied). Tested in Node (test/home/scratch-page-typing.test.js).
const { getPointsAfterKey } = require('./points-edit.ts');

type Point = { text: string; depth: number };
// The cursor line: its words, its level, and the level of the line saved just before it (null when none was saved yet)
type CursorLine = { text: string; depth: number; lastDepth: number | null };
type TypingStep =
  { action: 'save'; text: string; depth: number } | { action: 'depth'; depth: number } | { action: 'none' };

const NONE: TypingStep = { action: 'none' };

/** @returns the words on one line, trimmed ('' when there are none) */
function toWords(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** @returns the level the line moves to after Tab or Shift+Tab, or null when it stays (the list is the saved line
 * above and the cursor line, so the editor's rules keep the level to at most one below the line above) */
function getDepthAfter(line: CursorLine, keyName: string): number | null {
  if (line.lastDepth === null) return null; // nothing saved above: the line stays at the top level
  const points: Point[] = [
    { text: 'above', depth: line.lastDepth },
    { text: line.text, depth: line.depth }
  ];
  const change = getPointsAfterKey(points, 1, keyName);
  const depth = change ? change.points[1].depth : line.depth;
  return depth === line.depth ? null : depth;
}

/** @param keyName Enter, Tab or Shift+Tab (any other key does nothing)
 * @returns what the cursor line does: save its words, change its level, or nothing */
function getTypingStep(line: CursorLine, keyName: string): TypingStep {
  if (keyName === 'Enter') {
    const text = toWords(line.text);
    return text ? { action: 'save', text, depth: line.depth } : NONE;
  }
  if (keyName !== 'Tab' && keyName !== 'Shift+Tab') return NONE;
  const depth = getDepthAfter(line, keyName);
  return depth === null ? NONE : { action: 'depth', depth };
}

/** @returns the words to save for an edited thought, or null when there is no edit (unchanged, or emptied: the old
 * words stay) */
function getEditedWords(oldText: string, typed: string): string | null {
  const words = toWords(typed);
  return words && words !== toWords(oldText) ? words : null;
}

if (typeof module !== 'undefined') module.exports = { getTypingStep, getEditedWords };
