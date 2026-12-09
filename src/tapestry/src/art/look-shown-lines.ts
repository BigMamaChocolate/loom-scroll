// caps: none
// Tapestry (art): which lines of a block of words the reader can see. A line a clamp ("...") or a clipping box hides
// is not a word on the card: the placing rules (clearance from curves, one left edge) must not count it, or a hidden
// seventh line near a curve stops the visible three from moving in line with their card.
//   getShownLines(lines, clips) -> the lines whose middle is inside every clip, in the same order
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/art/look-shown-lines.test.js.

type Box = { left: number; top: number; width: number; height: number };
const HALF = 2;

/** True when the middle of `line` lies inside `clip`. */
function isInsideClip(line: Box, clip: Box): boolean {
  const middleX = line.left + line.width / HALF,
    middleY = line.top + line.height / HALF;
  return (
    middleX >= clip.left &&
    middleX <= clip.left + clip.width &&
    middleY >= clip.top &&
    middleY <= clip.top + clip.height
  );
}

/** @returns the lines that are inside every clip box (the boxes of the clipping ancestors, in the lines' own px) */
function getShownLines<T extends Box>(lines: readonly T[], clips: readonly Box[]): T[] {
  return lines.filter((line) => clips.every((clip) => isInsideClip(line, clip)));
}

if (typeof module !== 'undefined') module.exports = { getShownLines };
