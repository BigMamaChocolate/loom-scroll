// caps: none
// Tapestry (art): the shared button line across cards side by side (user, 2026-11-12: "Buttons are not
// horizontally aligned in Headlines"). Cards of one row that start on one top share one button line wherever each can
// reach it: a line only moves down (the words above it stay put) and never past its card's lowest line (the 30 px foot
// gap, at least 30 px under buttons). Cards that cannot all reach one line keep their own.
//   getSharedButtonLines(feet) -> the line each foot takes, in the same order
//   getLineDrop(boxes, isInside, rule) -> how far a card's buttons may drop inside its real shape
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/art/look-button-line.test.js.
const { getMisses } = require('./look-clear.ts');

/** One card's foot: its top, where its button line ends now, and the lowest that line may go (all in the row's px). */
type Foot = { top: number; line: number; lowest: number };

function getSharedButtonLines(feet: readonly Foot[]): number[] {
  const lines = feet.map((foot) => foot.line),
    tops = new Map<number, number[]>();
  feet.forEach((foot, index) => tops.set(foot.top, (tops.get(foot.top) || []).concat(index)));
  for (const group of tops.values()) {
    const order = group.slice().sort((first, second) => feet[first].line - feet[second].line);
    let cluster: number[] = [],
      deepest = -Infinity,
      ceiling = Infinity;
    const close = () => {
      if (cluster.length > 1) for (const index of cluster) lines[index] = deepest;
    };
    for (const index of order) {
      const { line, lowest } = feet[index];
      if (cluster.length && Math.max(deepest, line) > Math.min(ceiling, lowest)) {
        close();
        cluster = [];
        deepest = -Infinity;
        ceiling = Infinity;
      }
      cluster.push(index);
      deepest = Math.max(deepest, line);
      ceiling = Math.min(ceiling, lowest);
    }
    close();
  }
  return lines;
}

type Box = { x: number; y: number; w: number; h: number };
/** How far the line must go to meet its neighbours, the room kept under a button and off a curve (all px). */
type DropRule = { reach: number; under: number; curve: number };

/** The step (px) the drop is tried by; the reach itself is always tried last, so lines meet exactly. */
const DROP_STEP = 2;
const HALF = 2;

/**
 * How far (px, at most `reach`) a card's row buttons may drop inside the card's real shape: every button keeps `curve`
 * from each edge and curve and `under` from the foot below it. The part's own bottom is not the limit: a part may run
 * on past its flat foot (Next event's tail). Boxes are in the part's px.
 */
function getLineDrop(boxes: readonly Box[], isInside: (x: number, y: number) => boolean, rule: DropRule): number {
  if (!boxes.length || rule.reach <= 0) return 0;
  const isClear = (drop: number) =>
    boxes.every((box) => !getMisses([{ ...box, y: box.y + drop }], isInside, rule.curve).length) &&
    boxes.every((box) => {
      const foot = box.y + box.h + drop + rule.under;
      return isInside(box.x, foot) && isInside(box.x + box.w / HALF, foot) && isInside(box.x + box.w, foot);
    });
  let best = 0;
  for (let step = 1; step <= Math.ceil(rule.reach / DROP_STEP); step++) {
    const drop = Math.min(step * DROP_STEP, rule.reach);
    if (!isClear(drop)) break;
    best = drop;
  }
  return best;
}

/** A "..." and the room its row has to give: `own` and `target` are the two centres (px), `spare` the room between
 *  the row's other buttons (or its left inset) and this "...". */
type MoreSpot = { own: number; target: number; spare: number };

/**
 * How far (px) a card's "..." moves left to stand on the same vertical line as the "..." of the card under it (user,
 * 2026-11-15: "move the voice memo buttons to align with the Capture buttons"). Never right, and 0 (the row keeps its
 * place) when the row has less room to give than the move needs, so no label is squeezed.
 */
function getMoreShift({ own, target, spare }: MoreSpot): number {
  const shift = own - target;
  return shift > 0 && shift <= spare ? shift : 0;
}

if (typeof module !== 'undefined') module.exports = { getSharedButtonLines, getLineDrop, getMoreShift };
