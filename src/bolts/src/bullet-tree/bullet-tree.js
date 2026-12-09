// caps: none
// Bullet tree: a nested-bullet note as a flat list of points, { text, depth } in reading order (depth 0 = top level). A
// point is a sub-point of the nearest point above it with a lower depth, and may sit at most one level below the point
// before it. Every function returns a new list and never changes the one it was given. Pure (tested in Node:
// test/bullet-tree/bullet-tree.test.js); the Scratch capture editor on Work Home draws it.

/** @typedef {{ text: string, depth: number }} BulletPoint */
/** @typedef {{ start: number, end: number }} PointRange the points from start up to (not including) end */

const BULLET_LINE = /^([ \t]*)[-*+](?:[ \t]+(.*))?$/;
const DEFAULT_SPACES_PER_LEVEL = 2;
const TOP_LEVEL = 0;

/** @param {BulletPoint[]} points
 * @returns {BulletPoint[]} the same points with each depth held to at most one below the point before */
function clampDepths(points) {
  const clamped = [];
  for (const point of points) {
    const limit = clamped.length ? clamped[clamped.length - 1].depth + 1 : TOP_LEVEL;
    clamped.push({ text: point.text, depth: Math.max(TOP_LEVEL, Math.min(point.depth, limit)) });
  }
  return clamped;
}

/** @param {BulletPoint[]} points @param {number} index
 * @returns {PointRange} the point and all its sub-points */
function getSubtreeRange(points, index) {
  let end = index + 1;
  while (end < points.length && points[end].depth > points[index].depth) end++;
  return { start: index, end };
}

/** @param {BulletPoint[]} points @param {PointRange} range @param {number} change
 * @returns {BulletPoint[]} the points in the range moved by change levels */
function shiftRange(points, range, change) {
  return points.map((point, index) =>
    index >= range.start && index < range.end ? { text: point.text, depth: point.depth + change } : point
  );
}

/** @param {string} markdown
 * @returns {BulletPoint[]} the points of a nested-bullet note; tabs or spaces, any - * + marker */
function parseBullets(markdown) {
  const lines = String(markdown || '')
    .split(/\r?\n/)
    .filter((line) => line.trim());
  const spaceRuns = lines.map((line) => (/^ +/.exec(line) || [''])[0].length).filter(Boolean);
  const unit = spaceRuns.length ? Math.min(...spaceRuns) : DEFAULT_SPACES_PER_LEVEL;
  const points = lines.map((line) => {
    const bullet = BULLET_LINE.exec(line);
    if (!bullet) return { text: line.trim(), depth: TOP_LEVEL };
    const indent = bullet[1];
    const tabs = (indent.match(/\t/g) || []).length;
    return { text: (bullet[2] || '').trim(), depth: tabs + Math.floor(indent.replace(/\t/g, '').length / unit) };
  });
  return clampDepths(points);
}

/** @param {BulletPoint[]} points @returns {string} the note text: tab-indented "- " bullets, one per line */
function formatBullets(points) {
  return points.map((point) => `${'\t'.repeat(point.depth)}-${point.text ? ` ${point.text}` : ''}\n`).join('');
}

/** @param {BulletPoint[]} points @param {number} index the point to insert after (-1 = at the top)
 * @param {{ text: string, depth?: number }} entry the new point; its depth defaults to the depth of the point before
 * @returns {BulletPoint[]} */
function insertBullet(points, index, entry) {
  const before = points[index];
  const wanted = entry.depth === undefined ? (before ? before.depth : TOP_LEVEL) : entry.depth;
  const limit = before ? before.depth + 1 : TOP_LEVEL;
  const added = { text: entry.text, depth: Math.max(TOP_LEVEL, Math.min(wanted, limit)) };
  return [...points.slice(0, index + 1), added, ...points.slice(index + 1)];
}

/** @param {BulletPoint[]} points @param {number} index @param {string} text @returns {BulletPoint[]} */
function editBullet(points, index, text) {
  return points.map((point, position) => (position === index ? { text, depth: point.depth } : point));
}

/** The point and its sub-points move one level in. Nothing changes for the first point or one that is already
 * one level below the point above.
 * @param {BulletPoint[]} points @param {number} index @returns {BulletPoint[]} */
function indentBullet(points, index) {
  if (index <= 0 || index >= points.length || points[index].depth > points[index - 1].depth) return points;
  return shiftRange(points, getSubtreeRange(points, index), 1);
}

/** The point and its sub-points move one level out. Nothing changes at the top level.
 * @param {BulletPoint[]} points @param {number} index @returns {BulletPoint[]} */
function liftBullet(points, index) {
  if (index < 0 || index >= points.length || points[index].depth === TOP_LEVEL) return points;
  return shiftRange(points, getSubtreeRange(points, index), -1);
}

/** The point goes; its sub-points move up a level so they stay under the point above.
 * @param {BulletPoint[]} points @param {number} index @returns {BulletPoint[]} */
function removeBullet(points, index) {
  if (index < 0 || index >= points.length) return points;
  const { end } = getSubtreeRange(points, index);
  const lifted = shiftRange(points, { start: index + 1, end }, -1);
  return clampDepths([...lifted.slice(0, index), ...lifted.slice(index + 1)]);
}

/** @param {BulletPoint} point @returns {boolean} */
function hasWords(point) {
  return point.text.trim().length > 0;
}

/** @param {BulletPoint[]} points @returns {boolean} whether any point has words */
function hasBulletText(points) {
  return points.some(hasWords);
}

/** Blank points go, except a blank one that still has a sub-point with words (so the tree keeps its shape).
 * @param {BulletPoint[]} points @returns {BulletPoint[]} */
function dropEmptyBullets(points) {
  const hasWordsBelow = (index) => {
    const { end } = getSubtreeRange(points, index);
    return hasBulletText(points.slice(index + 1, end));
  };
  return clampDepths(points.filter((point, index) => hasWords(point) || hasWordsBelow(index)));
}

if (typeof module !== 'undefined') {
  module.exports = {
    parseBullets,
    formatBullets,
    insertBullet,
    editBullet,
    indentBullet,
    liftBullet,
    removeBullet,
    dropEmptyBullets,
    hasBulletText
  };
}
