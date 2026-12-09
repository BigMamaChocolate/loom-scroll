// caps: none
// Bolts (pure): what the model is shown of a long clipping, so a long transcript still fits its window.
// getClipExcerpt(text, reach) -> the text whole when it fits in `reach` characters, else its start, its middle and its
// end (a third of the reach each), the cuts marked "[...]". Not a string: an empty text.
// Tested in Node (test/clip-excerpt/clip-excerpt.test.js).
const CUT = '\n[...]\n';
const PARTS = 3;
const HALF = 2;

function getClipExcerpt(text: unknown, reach: number): string {
  if (typeof text !== 'string') return '';
  if (text.length <= reach) return text;
  const part = Math.floor((reach - CUT.length * (PARTS - 1)) / PARTS);
  const middleStart = Math.floor((text.length - part) / HALF);
  return [text.slice(0, part), text.slice(middleStart, middleStart + part), text.slice(-part)].join(CUT);
}

if (typeof module !== 'undefined') module.exports = { getClipExcerpt };
