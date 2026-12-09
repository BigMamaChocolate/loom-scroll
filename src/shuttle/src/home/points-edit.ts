// caps: none
// Shuttle (mapping): Work Home's bullet capture. The bolt's bullet list (bolts/src/bullet-tree) in, what the capture
// editor shows and does out: the starting points, what each key does to the list, and what Save writes. Pure (tested in
// Node: test/home/points-edit.test.js); the view (tapestry/src/home/home-points.ts) draws and listens.
const {
  parseBullets,
  formatBullets,
  insertBullet,
  editBullet,
  indentBullet,
  liftBullet,
  removeBullet,
  dropEmptyBullets,
  hasBulletText
} = require('../../../bolts/src/bullet-tree/bullet-tree.js');

type Point = { text: string; depth: number };
type PointsChange = { points: Point[]; focus: number };

/** @param templateText the user's Scratch template @param typed what was already in the box
 * @returns the points the editor opens with: the template's, with typed words as the first point */
function getStartPoints(templateText: string, typed: string): Point[] {
  const points: Point[] = parseBullets(templateText);
  const words = typed.trim();
  if (!points.length) return [{ text: words, depth: 0 }];
  return words ? editBullet(points, 0, words) : points;
}

/** @param keyName Tab, Shift+Tab, Enter or Backspace (anything else changes nothing)
 * @returns the new list and the point to focus after a key in a point, or null when the key changes nothing */
function getPointsAfterKey(points: Point[], index: number, keyName: string): PointsChange | null {
  if (keyName === 'Tab') return { points: indentBullet(points, index), focus: index };
  if (keyName === 'Shift+Tab') return { points: liftBullet(points, index), focus: index };
  if (keyName === 'Enter') return { points: insertBullet(points, index, { text: '' }), focus: index + 1 };
  if (keyName === 'Backspace' && points.length > 1 && !points[index].text) {
    return { points: removeBullet(points, index), focus: Math.max(0, index - 1) };
  }
  return null;
}

/** @returns the list with a blank sub-point under the point at index, and that new point to focus; null when there is
 * no such point */
function getSubPointInsert(points: Point[], index: number): PointsChange | null {
  if (!points[index]) return null;
  return { points: insertBullet(points, index, { text: '', depth: points[index].depth + 1 }), focus: index + 1 };
}

/** @returns the note text to write and the points it holds (blank ones dropped), or null when nothing is written */
function getPointsSave(points: Point[]): { text: string; points: Point[] } | null {
  const kept: Point[] = dropEmptyBullets(points);
  return hasBulletText(kept) ? { text: formatBullets(kept), points: kept } : null;
}

if (typeof module !== 'undefined')
  module.exports = { getStartPoints, getPointsAfterKey, getSubPointInsert, getPointsSave };
