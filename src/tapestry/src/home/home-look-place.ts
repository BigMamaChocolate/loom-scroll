// caps: none
// Tapestry (view): Home, Look 2: places the slots of the rows in few layout passes. A slot's shape, padding, words,
// button labels and art need layout reads (the card's padding under its button line, the width the buttons take, the
// height a growing card takes); read slot by slot, each read forced a style recalc and a layout of what the slot
// before had just written. Here all the writes go first, then all the reads, and so on: the result on the page is the
// same, found in a handful of layout passes however many slots there are.
//   placeLookEntries(view, entries, total) -> places each { item, part } of entries (view: the Look 2 view)
// Tested in Node: tapestry/test/home/home-look-place.test.js.
const { getClipFacts, getClipPath } = require('../art/look-shapes.ts');
const { getMotifClip, getMotifMaskCss } = require('../art/look-motif-mask.ts');
const { setInlineSide } = require('./home-look-inline-sides.ts');
const { setPartClip } = require('./home-look-part-clip.ts');
const { getTextLines, getTitleFloor, getTitleLines } = require('../art/look-tokens.ts');
const { getFootPadding } = require('../art/look-clear.ts');
const { getLookTitleSize } = require('./home-look-quote-text.ts');
const { getArtCover } = require('./home-look-motion.ts');
const { placeVideoCard } = require('./home-tides-video-place.ts');
const { setShortLabelsOf } = require('./home-short-label.ts');
const { getWrappedCircles } = require('./home-look-wrap-circle.ts');
import type { LoomEl } from '../types/dom';
import type { PlacedPart, PlacedRow } from '../types/look-pack';

type Size = { w: number; h: number };
type PlaceEntry = { item: any; part: PlacedPart; row?: PlacedRow };
type Placing = PlaceEntry & { size: Size; article: any; foot: number | null };

/** Rule 11 read: a card's padding under its button line when that line is in the flow (it then keeps 30 px from the
 *  foot), else null. Reads the layout: done for every card together, after every card's padding is written. */
function readFootPadding(article: any, isPhone: boolean): number | null {
  const push = article.querySelector(':scope > .wh-push');
  if (!push || isPhone || getComputedStyle(push).position === 'absolute') return null;
  return parseFloat(getComputedStyle(article).paddingBottom) || 0;
}

/** The rest of a text card's words once its foot padding is read: title size and lines, text lines, the floor. */
function setLookWords(placed: Placing) {
  const { article, foot, size } = placed,
    slotId = placed.item.part.id,
    textLines = getTextLines(slotId);
  if (foot !== null) setInlineSide(article, 'padding-bottom', getFootPadding(foot) + 'px');
  article.style.setProperty('--wh-l2-title', getLookTitleSize(article, slotId, size.w));
  article.style.setProperty('--wh-l2-lines', String(getTitleLines(slotId)));
  if (textLines) {
    article.dataset.textLines = String(textLines);
    article.style.setProperty('--wh-l2-text-lines', String(textLines));
  } else {
    delete article.dataset.textLines;
    article.style.removeProperty('--wh-l2-text-lines');
  }
  article.dataset.floor = String(getTitleFloor());
}

/** The plan row of a slot: today's rows are in the look plan, the desktop's tide rows (the feed's later rows) in the
 *  tides (the phone's tide cards keep the phone's own pass). */
function getRowOf(view: any, item: any, row?: PlacedRow): PlacedRow | undefined {
  return (
    row ??
    view.lookPlan?.rows?.find((one) => one.key === item.row) ??
    (view.isLookPhone?.() ? [] : view.tideRows || []).find((one) => one.key === item.row)
  );
}

/** The slots of the circles a card wraps (its bite or holes hold their middle), read from its row's plan. */
function getWrappedCircleSlots(view: any, find: { item: any; part: PlacedPart; row?: PlacedRow }): LoomEl[] {
  const { item, part } = find,
    parts: PlacedPart[] = getRowOf(view, item, find.row)?.parts ?? [],
    found = parts.findIndex((each) => each.id === part.id);
  if (found < 0) return [];
  const slots = getWrappedCircles(parts)[found].map(
    (circle) => (view.lookParts || []).find((each) => each.row === item.row && each.part.id === circle)?.el
  );
  return slots.filter(Boolean);
}

/** Whether a slot holds a glyph that shows (the clear pass may have left it out). */
function hasGlyph(slot: LoomEl): boolean {
  const glyph = slot.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)') as LoomEl | null;
  return !!glyph && glyph.style.display !== 'none';
}

/** Places the slots in few layout passes: all shapes and paddings, then the reads of those paddings, then all the
 *  words and button labels (rule 13), then the growing slots' heights, then the clips, pictures and lines. */
function placeLookEntries(view: any, entries: PlaceEntry[], total: number) {
  const placing: Placing[] = entries.map(({ item, part }) => {
    const isColumn = typeof part.rect.w !== 'number', // (the narrow recipe: one column, in the flow)
      size = { w: isColumn ? total : Number(part.rect.w), h: Number(part.rect.h) };
    view.setLookShape(item.el, part, size);
    return { item, part, size, article: view.setLookText(item, size, isColumn ? 'column' : 'board'), foot: null };
  });
  const cards = placing.filter((each) => each.article),
    isPhone = cards.length > 0 && view.isLookPhone();
  for (const each of cards) each.foot = readFootPadding(each.article, isPhone);
  for (const each of cards) setLookWords(each);
  setShortLabelsOf(cards.map((each) => each.article)); // (rule 13: "Open note" reads "Open" where it cannot fit)
  for (const { item, part, size } of placing) placeVideoCard(item.el, part, size); // (a liked video in a Motif)
  const grown = placing.map(({ item, part, size }) =>
    part.canGrow ? { ...size, h: Math.max(size.h, item.el.offsetHeight) } : size
  );
  // (a card that wraps a circle holding a glyph draws none of its own, so the circles are drawn first)
  const circles = placing.map(({ item, part }, index) =>
    getWrappedCircleSlots(view, { item, part, row: entries[index].row })
  );
  const order = [...placing.keys()].sort((first, second) => circles[first].length - circles[second].length);
  order.forEach((index) => {
    const { item, part } = placing[index],
      slotElement = item.el,
      clip = part.clip && getClipPath(part.clip, { ...grown[index], ...getClipFacts(part) });
    // (a Runner Motif part is cut to its own outline and bites: art/look-motif-mask.ts)
    if (part.motif) {
      setPartClip(slotElement, getMotifClip(part.motif));
      slotElement.style.cssText += getMotifMaskCss(part.motif);
    } else setPartClip(slotElement, clip ? `path("${clip}")` : '');
    // a picture is drawn taller than its window by the drift each way, so its edge never shows while it moves
    const cover = getArtCover(grown[index]);
    for (const img of Array.from<LoomEl>(slotElement.querySelectorAll('.wh-pic-img'))) {
      img.style.top = cover.top + 'px';
      img.style.height = cover.height + 'px';
    }
    const hasCircleGlyph = circles[index].some(hasGlyph);
    view.drawLookLines(slotElement, hasCircleGlyph ? { ...part, hasCircleGlyph } : part, grown[index]);
  });
}

/** A slot placed by itself (a tide row's slots come one at a time, a circle after the card that wraps it): the cards
 *  of its row that wrap it and were drawn with a glyph give it up when this circle holds a glyph. */
function setWrappersRedrawn(view: any, item: any, row?: PlacedRow) {
  if (view.isLookPhone?.() || !hasGlyph(item.el)) return;
  const parts: PlacedPart[] = getRowOf(view, item, row)?.parts ?? [],
    wraps = getWrappedCircles(parts);
  parts.forEach((part, index) => {
    if (!wraps[index].includes(item.part.id)) return;
    const slot = (view.lookParts || []).find((each) => each.row === item.row && each.part.id === part.id);
    if (!slot || !hasGlyph(slot.el)) return;
    const size = { w: Number(part.rect.w), h: Math.max(Number(part.rect.h), part.canGrow ? slot.el.offsetHeight : 0) };
    view.drawLookLines(slot.el, { ...part, hasCircleGlyph: true }, size);
  });
}

if (typeof module !== 'undefined') module.exports = { placeLookEntries, setWrappersRedrawn };
