// caps: none
// A waiting phone capture holds a thought and, when the owner indented while typing on the phone, its sub-bullets: the
// words on the first line, then one indented "- " bullet line per sub-bullet (two spaces a level, as on the page). That
// is exactly what the page file would hold, so folding the capture in keeps the sub-bullets with their thought, in
// order, at the right depth. A plain capture (one line, or Shortcut text with no indented bullets) has none.
//   splitCaptureThought(text)             -> { words, points }: the thought's words and its sub-bullets { text, depth }
//   addCaptureSubBullet(text, entry)      -> the capture text with one more sub-bullet at the end (level held to one
//                                            below the line before, as the page does)
//   replaceCaptureWords(text, words)      -> the capture text with new words and the same sub-bullets
//   replaceCapturePoint(text, index, words)  -> the same with sub-bullet number index (1 = the first) in new words
//   insertCapturePoint(text, entry)       -> the capture text with a line after the block of sub-bullet
// entry.pointIndex
// Pure (tested in Node: test/phone-inbox/capture-sub-bullets.test.js).

const { getInsertPlace } = require('../bullet-tree/sub-point-ops.js');

const SUB_BULLET_LINE = /^([ \t]+)[-*+](?:[ \t]+(.*))?$/;
const SPACES_PER_LEVEL = 2;
const FIRST_SUB_LEVEL = 1;

type Point = { text: string; depth: number };

/** @returns the words on one line, trimmed */
function toWords(text: string): string {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** @returns the level of an indent (a tab or two spaces is one level) */
function getLevel(indent: string): number {
  const tabs = (indent.match(/\t/g) || []).length;
  return tabs + Math.floor(indent.replace(/\t/g, '').length / SPACES_PER_LEVEL);
}

/** @returns each level held to one below the one before (the first is level 1) */
function clampPoints(points: Point[]): Point[] {
  const clamped: Point[] = [];
  for (const point of points) {
    const limit = clamped.length ? clamped[clamped.length - 1].depth + 1 : FIRST_SUB_LEVEL;
    clamped.push({ text: point.text, depth: Math.max(FIRST_SUB_LEVEL, Math.min(point.depth, limit)) });
  }
  return clamped;
}

/** @param text a capture's words (the record's body)
 * @returns the thought's words (lines before the first indented bullet, joined on one line) and its sub-bullets */
function splitCaptureThought(text: string): { words: string; points: Point[] } {
  const lines = String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n');
  const first = lines.findIndex((line, index) => index > 0 && SUB_BULLET_LINE.test(line));
  if (first < 0) return { words: toWords(lines.join(' ')), points: [] };
  const points: Point[] = [];
  for (const line of lines.slice(first)) {
    const bullet = SUB_BULLET_LINE.exec(line);
    if (bullet) points.push({ text: toWords(bullet[2] || ''), depth: getLevel(bullet[1]) });
    else if (line.trim() && points.length)
      points[points.length - 1].text = toWords(`${points[points.length - 1].text} ${line}`);
  }
  return { words: toWords(lines.slice(0, first).join(' ')), points: clampPoints(points.filter((point) => point.text)) };
}

/** @returns the capture text for these words and sub-bullets (the page's own bullet lines) */
function joinCaptureThought(words: string, points: Point[]): string {
  return [words, ...points.map((point) => `${'  '.repeat(point.depth)}- ${point.text}`)].join('\n');
}

/** @param text the capture's words @param entry the new sub-bullet's words and level (1 = directly under the thought)
 * @returns the capture text with the sub-bullet last; blank words change nothing */
function addCaptureSubBullet(text: string, entry: { text: string; depth: number }): string {
  const words = toWords(entry.text);
  const { words: top, points } = splitCaptureThought(text);
  if (!words) return String(text || '');
  return joinCaptureThought(top, clampPoints([...points, { text: words, depth: entry.depth }]));
}

/** @returns the capture text with the new words on top of the same sub-bullets */
function replaceCaptureWords(text: string, words: string): string {
  const { points } = splitCaptureThought(text);
  return joinCaptureThought(toWords(words), points);
}

/** @returns the capture text with sub-bullet number `index` (1 = the first) in new words, its level and the
 * others kept;
 * blank words or a missing sub-bullet change nothing */
function replaceCapturePoint(text: string, index: number, words: string): string {
  const { words: top, points } = splitCaptureThought(text);
  const clean = toWords(words);
  if (!clean || !points[index - 1]) return String(text || '');
  return joinCaptureThought(
    top,
    points.map((point, position) => (position === index - 1 ? { ...point, text: clean } : point))
  );
}

/** @param entry the new line's words and level, and pointIndex: the sub-bullet the line was opened under
 * @returns the capture text with the line after that sub-bullet's block (see bullet-tree/sub-point-ops.js) */
function insertCapturePoint(text: string, entry: { pointIndex: number; text: string; depth: number }): string {
  const { words: top, points } = splitCaptureThought(text);
  const clean = toWords(entry.text);
  const spot = getInsertPlace([{ text: top, depth: 0 }, ...points], entry.pointIndex, entry.depth);
  if (!clean || !spot) return String(text || '');
  const insertAt = spot.at - 1;
  return joinCaptureThought(top, [
    ...points.slice(0, insertAt),
    { text: clean, depth: spot.depth },
    ...points.slice(insertAt)
  ]);
}

if (typeof module !== 'undefined')
  module.exports = {
    splitCaptureThought,
    addCaptureSubBullet,
    replaceCaptureWords,
    replaceCapturePoint,
    insertCapturePoint
  };
