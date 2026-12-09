// caps: none
// Tapestry (view): Home, Look 2: the across positions a moved glyph lines up with (home-glyph-clear.ts `anchors`).
// Line art beside words lines up with the text block: its left edge, middle and right edge, the card's inner right
// edge (as far in from its right side as the words are from its left) and the card's middle.
//   getAnchors(spans, card) -> the five positions, [] with no words (pure)
//   readGlyphAnchors(part) -> the same, read from a drawn part in its own px (the page)
// Tested in Node: tapestry/test/home/home-glyph-anchors.test.js (getAnchors; the page part runs in Obsidian).

const HALF = 2;
const TEXT_NODE = 3;
const NOT_WORDS = 'button, .wh-sample-pill, .wh-l2-sym, .wh-l2-artedit';

type Span = { left: number; right: number };
type CardSpan = { left: number; width: number };

/** @returns the text block's left, middle and right edges, the card's inner right edge and its middle */
function getAnchors(spans: Span[], card: CardSpan): number[] {
  if (!spans.length) return [];
  const left = Math.min(...spans.map((span) => span.left)),
    right = Math.max(...spans.map((span) => span.right));
  return [
    left,
    (left + right) / HALF,
    right,
    card.left + card.width - (left - card.left),
    card.left + card.width / HALF
  ];
}

/** True for an element with its own words that is neither the stamp, a button, the line art nor centred. */
function isTextLeaf(leaf: HTMLElement): boolean {
  if (leaf.closest(NOT_WORDS)) return false;
  const hasText = Array.from(leaf.childNodes).some(
    (node) => node.nodeType === TEXT_NODE && (node.textContent || '').trim()
  );
  return hasText && !/center/.test(getComputedStyle(leaf).textAlign);
}

/** @returns the line boxes of an element's words (a paragraph's lines, not its whole block) */
function getLineRects(leaf: HTMLElement): DOMRect[] {
  const range = document.createRange();
  range.selectNodeContents(leaf);
  return Array.from(range.getClientRects());
}

/** @returns the anchors of a drawn part, in the part's px (the part's enter animation may scale it: taken back out) */
function readGlyphAnchors(part: HTMLElement): number[] {
  const frame = part.getBoundingClientRect(),
    scale = frame.width / part.offsetWidth || 1,
    card = part.querySelector<HTMLElement>(':scope > .wh-l2-card:not(.wh-pic)') || part,
    cardRect = card.getBoundingClientRect(),
    leaves = Array.from(part.querySelectorAll<HTMLElement>('*')).filter(isTextLeaf),
    rects = leaves.flatMap(getLineRects).filter((rect) => rect.width && rect.height),
    spans = rects.map((rect) => ({ left: (rect.left - frame.left) / scale, right: (rect.right - frame.left) / scale }));
  return getAnchors(spans, { left: (cardRect.left - frame.left) / scale, width: cardRect.width / scale });
}

if (typeof module !== 'undefined') module.exports = { getAnchors, readGlyphAnchors };
