// caps: none
// Tapestry (pure): the rules of dragging a tag row in Settings > Your feed > Tags.
//   getMovedOrder(order, from, dest) -> a new order with the item at `from` moved to place `dest` (clamped to the
//   list; a `from` that is not in the list changes nothing). The order given is never changed.
//   getDropIndex({ pointerY, mids, from }) -> the place the dragged row (index `from`) takes when the pointer is at
//   height `pointerY`: how many of the other rows have their middle above the pointer. mids = every row's middle in
//   the layout before the drag.
//   getShiftOf({ index, from, dest, height }) -> how far (px) the row at `index` slides while row `from` is held over
//   place `dest`: up by one row height when it is passed going down, down when passed going up, else 0.
//   getStepIndex({ from, step, count }) -> the place one keyboard step (-1 up, 1 down) leads to, kept inside the list.
// Tested in Node: tapestry/test/settings/tag-order-rules.test.js.

/** @param {any[]} order any list (tags, or the row elements) @param {number} from @param {number} dest */
function getMovedOrder<T>(order: T[], from: number, dest: number): T[] {
  const next = order.slice();
  if (from < 0 || from >= next.length) return next;
  const [moved] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(dest, next.length)), 0, moved);
  return next;
}

function getDropIndex({ pointerY, mids, from }: { pointerY: number; mids: number[]; from: number }): number {
  return mids.filter((mid, index) => index !== from && mid < pointerY).length;
}

function getShiftOf(args: { index: number; from: number; dest: number; height: number }): number {
  const { index, from, dest, height } = args;
  if (from < dest && index > from && index <= dest) return -height;
  if (from > dest && index < from && index >= dest) return height;
  return 0;
}

function getStepIndex({ from, step, count }: { from: number; step: number; count: number }): number {
  return Math.max(0, Math.min(from + step, count - 1));
}

if (typeof module !== 'undefined') module.exports = { getMovedOrder, getDropIndex, getShiftOf, getStepIndex };
