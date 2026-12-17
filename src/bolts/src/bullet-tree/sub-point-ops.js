// caps: none
// Bullet tree: where a new sub-bullet goes when a typing line was opened under an existing sub-bullet. The points are
// the flat list of one thought ({ text, depth }, index 0 = the thought's own line, sub-bullets from depth 1). The line
// saves after the block (the point and all below it) of the ancestor-or-self of that sub-bullet at the line's level:
// its own level = a sibling right after its block; one deeper = its last child; shallower = after the parent's block.
// The level is held to 1 and to one below the row above. Pure (tested in Node: test/bullet-tree/sub-point-ops.test.js).

/** @typedef {{ text: string, depth: number }} Point */
const FIRST_SUB_LEVEL = 1;

/** @param {Point[]} points @param {number} index the sub-bullet the line is under @param {number} depth the
 * line's level
 * @returns {{ at: number, depth: number }|null} where to insert and the level to write; null when no such point */
function getInsertPlace(points, index, depth) {
  if (!points[index]) return null;
  const anchorDepth = Math.max(FIRST_SUB_LEVEL, Math.min(depth, points[index].depth));
  let anchor = index;
  while (anchor > 0 && points[anchor].depth > anchorDepth) anchor--;
  let end = anchor + 1;
  while (end < points.length && points[end].depth > points[anchor].depth) end++;
  const limit = points[end - 1].depth + 1;
  return { at: end, depth: Math.max(FIRST_SUB_LEVEL, Math.min(depth, limit)) };
}

if (typeof module !== 'undefined') module.exports = { getInsertPlace };
