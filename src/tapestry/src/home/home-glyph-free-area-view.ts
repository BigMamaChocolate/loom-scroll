// caps: none
// Tapestry (view): Home, desktop: the Inspiration word card's glyph fills the band freed above its words, between its
// label and its words (home-glyph-free-area.ts does the sums). The glyph is scaled about its own centre and moved
// there; the css keeps `translate` and `scale` apart from the scroll drift's `transform`.
//   fillFreeArea(view, item, { glyph, look, ride }) -> true when the card is that one and the band had room
//   getFreeBand(view, part) -> the biggest free stretch between two blocks of words, or null
// Run by clearLookGlyph (home-look-clear.ts). The measuring runs in the gate's real Obsidian.
// Tested in Node: tapestry/test/home/home-glyph-free-area-view.test.js.
const { getFreeAreaSpot } = require('./home-glyph-free-area.ts');
const { setGlyphClear } = require('./home-look-glyph.ts');

const PANEL_ID = 'panel';
const HALF = 2;

type Box = { x: number; y: number; w: number; h: number };
type Band = { top: number; bottom: number };
type Look = { glyph: Box; card: { w: number; h: number }; words: Box[]; isInside?: (x: number, y: number) => boolean };

const isButtonBlock = (unit: HTMLElement): boolean =>
  unit.classList.contains('wh-push') || unit.classList.contains('wh-actions');

/** @returns the biggest free stretch between two blocks of words in the part (the buttons are not words), in the
 *  part's px: the space freed above the words once they have come down; null when the words stand in one stack */
function getFreeBand(view: any, part: HTMLElement): Band | null {
  const spans: Band[] = [];
  for (const [unit, boxes] of view.getLookUnits(part) as Map<HTMLElement, Box[]>) {
    if (isButtonBlock(unit)) continue;
    for (const box of boxes) spans.push({ top: box.y, bottom: box.y + box.h });
  }
  spans.sort((first, second) => first.top - second.top);
  let best: Band | null = null,
    lowest = -Infinity;
  for (const span of spans) {
    const isBigger = !best || span.top - lowest > best.bottom - best.top;
    if (lowest > -Infinity && span.top > lowest && isBigger) best = { top: lowest, bottom: span.top };
    lowest = Math.max(lowest, span.bottom);
  }
  return best;
}

/** @returns the stretch under the lowest block of words down to the card's foot (the buttons are not words); null
 *  when there are no words */
function getBandUnder(view: any, part: HTMLElement, height: number): Band | null {
  const bottoms: number[] = [];
  for (const [unit, boxes] of view.getLookUnits(part) as Map<HTMLElement, Box[]>)
    if (!isButtonBlock(unit)) bottoms.push(...boxes.map((box) => box.y + box.h));
  return bottoms.length ? { top: Math.max(...bottoms), bottom: height } : null;
}

/** @returns where the drawn word (the frame in the word row) begins, in the part's px; Infinity when there is none */
function getWordTop(part: HTMLElement): number {
  const frame = part.querySelector<HTMLElement>('.wh-word-frame');
  if (!frame) return Infinity;
  const box = part.getBoundingClientRect();
  return (frame.getBoundingClientRect().top - box.top) / (box.width / part.offsetWidth || 1);
}

/** The word row has empty room over the drawn word: the glyph keeps its 20 px from the word itself, not from that room.
 *  @returns the band, and the words with the row's box starting at the drawn word (when the row starts at its foot) */
function trimToWord(band: Band, words: Box[], wordTop: number): { band: Band; words: Box[] } {
  const row = words.find((word) => Math.abs(word.y - band.bottom) < 1 && wordTop > word.y && wordTop < word.y + word.h);
  if (!row) return { band, words };
  const trimmed = { ...row, y: wordTop, h: row.h - (wordTop - row.y) };
  return { band: { ...band, bottom: wordTop }, words: words.map((word) => (word === row ? trimmed : word)) };
}

/** @param view the Home view (it reads the part's blocks), `item` the part, `glyph` its holder, `look` what the clear
 *  pass measured, `ride` the px the glyph has dropped
 *  @returns true when the glyph was placed in the space freed above the words, or, when that is too small for it (the
 *  words stand near the label), in the space under them; false leaves the usual search to run */
function fillFreeArea(view: any, item: any, put: { glyph: HTMLElement; look: Look; ride: number }): boolean {
  const { glyph, look, ride } = put;
  if (item.part?.id !== PANEL_ID || view.isLookPhone?.()) return false; // (the phone has its own way)
  const bands = [getFreeBand(view, item.el), getBandUnder(view, item.el, look.card.h)];
  const frameTop = getWordTop(item.el);
  let spot = null;
  for (const band of bands) {
    if (!band || spot) continue;
    const seen = trimToWord(band, look.words, frameTop);
    spot = getFreeAreaSpot({ ...look, ...seen });
  }
  if (!spot) return false;
  const part: HTMLElement = item.el,
    frame = part.getBoundingClientRect(),
    scale = frame.width / part.offsetWidth || 1,
    holder = glyph.getBoundingClientRect(),
    originX = look.glyph.x + look.glyph.w / HALF - (holder.left - frame.left) / scale,
    originY = look.glyph.y - ride + look.glyph.h / HALF - (holder.top - frame.top) / scale;
  setGlyphClear(part, glyph, { dx: spot.dx, dy: spot.dy + ride });
  glyph.style.setProperty('transform-origin', `${originX}px ${originY}px`);
  glyph.style.setProperty('scale', String(spot.scale));
  return true;
}

if (typeof module !== 'undefined') module.exports = { fillFreeArea, getFreeBand, getBandUnder, trimToWord };
