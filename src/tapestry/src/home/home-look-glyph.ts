// caps: none
// Tapestry (view): Home, Look 2: one slot's glyph. Which glyph it draws (the card's own choice from its ⚙, else the
// slot's motif), drawing it at the slot's size, and moving it to where the user put it (user, 2026-11-07: "PLACE the
// glyphs as well"; the offset is kept in settings.cardArt: shuttle/src/look/card-art.ts).
// Tested in Node: tapestry/test/home/home-look-glyph.test.js.
const { getThinSvg, getOrbitSvg } = require('./home-look-svg.ts');
const { getGlyphCentre } = require('./home-glyph-centre.ts');
const { drawSvgInto } = require('../art/svg-nodes.ts');
const { getDefaultGlyph } = require('./home-default-glyph.ts');
const { isRoomyCard } = require('./home-look-foot-words.ts');
const { drawLookSymbol, LOOK_SYMBOL_NAMES } = require('../art/look-symbols.ts');
const { drawCoverSymbol, getCoverRing } = require('../art/look-cover-symbols.ts');
const { getCardGlyph } = require('../../../shuttle/src/look/card-art.ts');
const { getShownOffset } = require('../art/look-shown-box.ts');
import type { LoomEl } from '../types/dom';

type GlyphPlace = { gx?: number; gy?: number };

/** The default glyph of a roomy card in a tall slot (the phone card's look: home-look-foot-words.ts), else none. */
function getRoomySymbol(slot, part): string | undefined {
  const isRoomy = isRoomyCard({
    isInScroll: !!slot.closest?.('.wh-l2-tide'),
    slotHeight: part.rect?.h || 0,
    hasPicture:
      part.tone === 'pic' || !!part.art || !!slot.querySelector?.('.wh-ph-media-tap, .wh-ph-media-hold, .wh-pic-frame')
  });
  return isRoomy ? getDefaultGlyph({ kind: part.id, key: part.source?.cardId ?? part.id }) : undefined;
}

/** The glyph a slot draws: the card's own choice (or none), else the slot's symbol; a bare picture slot (a tile, or a
 *  picture that failed) shows its tile motif; a roomy card in a tall slot its default glyph. An unknown saved name
 *  draws none. @param entry the card's settings */
function getSlotSymbol(entry, slot, part): string | undefined {
  if (part.hasCircleGlyph) return undefined; // (it wraps a circle that holds a glyph: owner, 2026-12-11)
  const isBare = slot.classList.contains('wh-l2-tile') || slot.classList.contains('wh-l2-noart');
  const glyph = getCardGlyph(
    entry,
    part.symbol ?? (isBare ? part.tileSymbol : undefined) ?? getRoomySymbol(slot, part)
  );
  return glyph === 'thin' || glyph === 'orbit' || LOOK_SYMBOL_NAMES.includes(glyph) ? glyph : undefined;
}

/** Where the clear pass (home-look-clear.ts) put each slot's automatic glyph, so a glyph drawn again keeps its place: a
 *  move in % of the card, or 'out' when the card has no clear spot for it at its size. */
const clearPlaces = new WeakMap<object, { dx: number; dy: number } | 'out'>();

/** True when the user chose this card's glyph or its place (the picture editor): that choice is never moved. */
function isGlyphChosen(entry: { glyph?: string } & GlyphPlace): boolean {
  return entry.glyph !== undefined || !!entry.gx || !!entry.gy;
}

/** Remembers (or with null forgets) where the clear pass put this slot's glyph, and puts it there: a move in px (the
 *  holder has no size of its own, so a % move would be nothing), or 'out' to leave the glyph out. */
function setGlyphClear(slot: object, glyph: LoomEl, place: { dx: number; dy: number } | 'out' | null) {
  if (place) clearPlaces.set(slot, place);
  else clearPlaces.delete(slot);
  if (place === 'out') glyph.style.setProperty('display', 'none');
  else glyph.style.removeProperty('display');
  if (place && place !== 'out') glyph.style.setProperty('translate', `${place.dx}px ${place.dy}px`);
  else glyph.style.removeProperty('translate');
  glyph.style.removeProperty('scale'); // (the free-area fill sets its size again, home-glyph-free-area-view.ts)
}

/** The glyph's own place: moved from the slot's spot by its offset (% of the card; its holder is the card's size).
 *  `translate`, not `transform`: the scroll drift animates the transform. */
function setGlyphPlace(glyph: { style: CSSStyleDeclaration }, entry: GlyphPlace) {
  if (entry.gx || entry.gy) glyph.style.setProperty('translate', `${entry.gx || 0}% ${entry.gy || 0}%`);
  else glyph.style.removeProperty('translate');
}

/** Tells the css where the glyph's centre is in its svg (px in view-box units: --gm-cx, --gm-cy), for the parts that
 *  turn about the whole glyph (home-glyph-motion.css). No centre leaves the css its own-middle fallback. */
function setGlyphCentre(glyph: { style: CSSStyleDeclaration }, centre: { x: number; y: number } | null) {
  if (!centre) return;
  glyph.style.setProperty('--gm-cx', `${centre.x}px`);
  glyph.style.setProperty('--gm-cy', `${centre.y}px`);
}

/** The markup each holder was drawn from, so a placing that draws the same glyph again can keep the holder. */
const drawnMarkup = new WeakMap<object, string>();

/** The holder for this markup: the slot's glyph from the last placing when it was drawn the same (its slow motion is a
 *  css animation on its parts; a new holder would start it over at 0 and flash without wh-gm-view), else a new one. The
 *  slot's other lines (the lead picture's frame) and an old glyph that is not kept are removed. */
function takeGlyphHolder(slot: LoomEl, symbol: string | undefined, markup: string): LoomEl {
  const old = slot.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)') as LoomEl | null;
  const isKept = !!old && old.classList.contains('wh-l2-sym-' + symbol) && drawnMarkup.get(old) === markup;
  for (const line of Array.from<LoomEl>(slot.querySelectorAll(':scope > .wh-l2-sym')))
    if (line !== old || !isKept) line.remove();
  if (old && isKept) {
    // (as a new holder has it: no place and no clear move; the clear pass moves it again)
    old.style.removeProperty('translate');
    old.style.removeProperty('display');
    return old;
  }
  const glyph = slot.createDiv({ cls: 'wh-l2-sym wh-l2-sym-' + symbol, attr: { 'aria-hidden': 'true' } });
  drawSvgInto(glyph, markup);
  drawnMarkup.set(glyph, markup);
  setGlyphCentre(glyph, getGlyphCentre(markup)); // (the thin rings get it too; nothing reads it)
  return glyph;
}

const SHOWN_PRECISION = 100;

/** The markup moved by (x, y) px inside its svg: the view box starts at minus the move, so the drawing sits further
 *  right and down by it and the svg's own box stays. No move gives the markup as it was. */
function getMovedMarkup(markup: string, move: { x: number; y: number }): string {
  if (!move.x && !move.y) return markup;
  const round = (value: number): number => Math.round(value * SHOWN_PRECISION) / SHOWN_PRECISION;
  return markup.replace(/viewBox="0 0 /, `viewBox="${round(-move.x)} ${round(-move.y)} `);
}

/** The svg of the slot's symbol at the slot's size. A quiet tile with a bite (the porthole's Capture seat) centres its
 *  symbol on what shows of it once the bite is cut (art/look-shown-box.ts), not on its whole box. */
function getGlyphMarkup(
  slot: LoomEl,
  symbol: string,
  look: { part; size: { w: number; h: number }; isDesktop?: boolean }
): string {
  const { part, size } = look;
  if (symbol === 'thin') return getThinSvg(size);
  if (symbol === 'orbit') return getOrbitSvg(size);
  const box = { width: size.w, height: size.h };
  // (a project's cover, not the board's empty ones, takes the Projects row's big art: look-cover-scale.ts)
  if (slot.hasAttribute('data-cover'))
    return drawCoverSymbol(
      symbol,
      { ...box, isProjectRow: part.source?.kind === 'cover', isDesktop: look.isDesktop },
      'currentColor'
    );
  const markup = drawLookSymbol(symbol, box, 'currentColor', part.id);
  if (!part.bite || !slot.classList.contains('wh-l2-tile')) return markup;
  return getMovedMarkup(markup, getShownOffset({ w: size.w, h: size.h }, part.bite));
}

/** Tells the "Add more projects" card right after a project cover how wide the solid ring of that cover's symbol is
 *  (--wh-plus-ring-cover, px) and how far down its middle is (--wh-plus-centre-cover, px), so its plus can take the
 *  same size on hover and stand on the same line (home-look-project-covers.css). */
function setPlusRing(
  slot: LoomEl,
  symbol: string,
  look: { part; size: { w: number; h: number }; isDesktop?: boolean }
) {
  const next = slot.nextElementSibling as LoomEl | null;
  if (!slot.hasAttribute('data-cover') || !next?.hasAttribute('data-add-project')) return;
  const { part, size } = look;
  const box = { width: size.w, height: size.h, isProjectRow: part.source?.kind === 'cover', isDesktop: look.isDesktop };
  const ring = getCoverRing(symbol, box);
  if (ring) {
    next.style.setProperty('--wh-plus-ring-cover', ring.diameter + 'px');
    next.style.setProperty('--wh-plus-centre-cover', ring.centreY + 'px');
  } else {
    next.style.removeProperty('--wh-plus-ring-cover');
    next.style.removeProperty('--wh-plus-centre-cover');
  }
}

/** Draws the slot's glyph (none on a framed lead picture or a words-only card, except the thin rings), in its place;
 *  one drawn the same as at the last placing is kept as it is (takeGlyphHolder).
 *  @returns the glyph's holder, or null when the slot has none */
function drawSlotGlyph(
  slot: LoomEl,
  look: { part; size: { w: number; h: number }; entry; isDesktop?: boolean }
): LoomEl | null {
  const { part, entry } = look;
  const symbol = getSlotSymbol(entry, slot, part);
  const isOwnLines = symbol === 'thin' || symbol === 'orbit'; // (drawn at the slot's size, whatever the card)
  const isDrawn = isOwnLines || (symbol && !part.hasFrame && !slot.classList.contains('wh-l2-card-only'));
  if (!isDrawn) {
    for (const line of Array.from<LoomEl>(slot.querySelectorAll(':scope > .wh-l2-sym'))) line.remove();
    return null;
  }
  const glyph = takeGlyphHolder(slot, symbol, getGlyphMarkup(slot, symbol, look));
  setPlusRing(slot, symbol, look);
  if (entry.gx || entry.gy) setGlyphPlace(glyph, entry); // (a new holder has no place to clear)
  const kept = clearPlaces.get(slot);
  if (kept && !isGlyphChosen(entry)) setGlyphClear(slot, glyph, kept);
  return glyph;
}

if (typeof module !== 'undefined')
  module.exports = {
    getMovedMarkup,
    getSlotSymbol,
    setGlyphCentre,
    setGlyphPlace,
    drawSlotGlyph,
    isGlyphChosen,
    setGlyphClear
  };
