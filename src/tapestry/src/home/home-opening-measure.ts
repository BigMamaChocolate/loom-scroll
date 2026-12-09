// caps: none
// Tapestry (view): Home: reads the greeting's first word off the page for the opening: its rect at rest, and where the
// wordmark (L + the linked OO + M) sits relative to it. Reads only; the numbers go to home-opening.ts.

type Rect = { left: number; top: number; width: number; height: number };

/** @returns {Rect} a DOM rect as a plain box */
function toRect(domRect: DOMRect): Rect {
  return { left: domRect.left, top: domRect.top, width: domRect.width, height: domRect.height };
}

/** @returns {{advance: number, left: number, right: number}} one letter set in the element's font (px, in the element's
 * own units): its advance width, and how far its ink reaches left of where it starts and right of where it starts
 * (the display face's swashes reach past the advance) */
function measureLetter(style: CSSStyleDeclaration, text: string) {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return { advance: 0, left: 0, right: 0 };
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  if (style.letterSpacing !== 'normal' && 'letterSpacing' in context)
    (context as any).letterSpacing = style.letterSpacing;
  const metrics = context.measureText(style.textTransform === 'uppercase' ? text.toUpperCase() : text);
  return { advance: metrics.width, left: metrics.actualBoundingBoxLeft, right: metrics.actualBoundingBoxRight };
}

/** @param greetEl the greeting element
 * @returns the first word's rect at rest, the screen px per own px (the desktop hero is zoomed), and the wordmark's
 * left edge and width measured from the word's left at scale 1 (screen px); null when the word is not in slots */
function measureWordmark(greetEl: any) {
  const word = greetEl.querySelector('.wh-wm-word'),
    slotA = word && word.querySelector('.wh-wm-slot-a'),
    slotB = word && word.querySelector('.wh-wm-slot-b'),
    pair = word && word.querySelector('.wh-wm-oo');
  if (!slotA || !slotB || !pair) return null;
  const rect = toRect(word.getBoundingClientRect()),
    scale = word.offsetWidth ? rect.width / word.offsetWidth : 1,
    style = getComputedStyle(word),
    letterA = measureLetter(style, slotA.getAttribute('data-from') || ''),
    letterB = measureLetter(style, slotB.getAttribute('data-from') || ''),
    slotAWidth = slotA.getBoundingClientRect().width,
    pairWidth = pair.getBoundingClientRect().width,
    // (ink, not advance: the L is right-aligned to the pair, the M starts where the pair ends)
    inkLeft = slotAWidth - letterA.advance * scale - letterA.left * scale,
    inkRight = slotAWidth + pairWidth + letterB.right * scale;
  return { word: rect, scale, markLeft: inkLeft, markWidth: inkRight - inkLeft, slotAWidth, pairWidth };
}

if (typeof module !== 'undefined') module.exports = { toRect, measureWordmark };
