// caps: none
// Shuttle (view model): what the user set on one Home card from the card's own ⚙ button (user, 2026-11-07): which
// picture it shows (`path`), where that picture sits in the card (`x`, `y`, 0-100, and `zoom`, 100-300), and
// which glyph it carries (`glyph`: a symbol name, or 'none') and where that glyph sits (`gx`, `gy`: an offset from
// the slot's own spot for it, in % of the card, -100..100; user, 2026-11-07: "PLACE the glyphs as well").
// Keyed by the note the card holds (`note:<path>`), so the choice follows the card to any slot and shows on that card
// only; user, 2026-11-10: "Hero pic choices keep disappearing"); a slot with no note (a today tile) is keyed by its
// slot id (the Look 2 part id). A tide's slot ids are positional and repeat in every tide, so they are never read as an
// old choice. Anything not set keeps the automatic choice.
// Tested in Node: test/look/card-art.test.js.

type CardArt = { path?: string; glyph?: string; x?: number; y?: number; zoom?: number; gx?: number; gy?: number };
type CardArtMap = Record<string, CardArt>;
type Point = { x: number; y: number };

const PERCENT_MAX = 100;
const ZOOM_MAX = 300;
const GLYPH_NAME = /^[a-z][a-z-]{0,30}$/;

const getIsMap = (raw: unknown): raw is Record<string, any> => !!raw && typeof raw === 'object' && !Array.isArray(raw);
const getIsNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const getClamped = (value: number): number => Math.min(PERCENT_MAX, Math.max(0, Math.round(value)));
const getClampedOffset = (value: number): number =>
  Math.min(PERCENT_MAX, Math.max(-PERCENT_MAX, Math.round(value))) || 0; // (|| 0: no -0)

/** @returns the glyph's offset, both numbers clamped, or {} when either is missing */
function getCleanGlyphPlace(raw: Record<string, any>): { gx?: number; gy?: number } {
  if (!getIsNumber(raw.gx) || !getIsNumber(raw.gy)) return {};
  return { gx: getClampedOffset(raw.gx), gy: getClampedOffset(raw.gy) };
}

/** @returns one card's settings with bad parts dropped, or null when nothing good is left */
function getCleanEntry(raw: unknown): CardArt | null {
  if (!getIsMap(raw)) return null;
  const entry: CardArt = {};
  if (typeof raw.path === 'string' && raw.path) entry.path = raw.path;
  if (typeof raw.glyph === 'string' && GLYPH_NAME.test(raw.glyph)) entry.glyph = raw.glyph;
  if (getIsNumber(raw.x) && getIsNumber(raw.y)) {
    entry.x = getClamped(raw.x);
    entry.y = getClamped(raw.y);
    if (getIsNumber(raw.zoom) && raw.zoom > PERCENT_MAX) entry.zoom = Math.min(ZOOM_MAX, Math.round(raw.zoom));
  }
  Object.assign(entry, getCleanGlyphPlace(raw));
  return Object.keys(entry).length ? entry : null;
}

/** @returns the saved map, every entry cleaned; an entry with nothing good left is dropped */
function getCleanCardArt(raw: unknown): CardArtMap {
  const result: CardArtMap = {};
  if (!getIsMap(raw)) return result;
  for (const cardId of Object.keys(raw)) {
    const entry = cardId ? getCleanEntry(raw[cardId]) : null;
    if (entry) result[cardId] = entry;
  }
  return result;
}

const TIDE_SLOT = /^(motif-\d+|tide-[abc])$/;

/** @returns the key a choice is saved under: the note the card holds, else its slot id */
function getCardArtKey(slotId: string, card?: { paths?: unknown; actions?: unknown } | null): string {
  const paths: unknown[] = Array.isArray(card?.paths) ? card.paths : [];
  const actions: Array<{ path?: unknown }> = Array.isArray(card?.actions) ? card.actions : [];
  const opens = actions.find((act) => act && act.path);
  const note = String(paths[0] || (opens && opens.path) || '');
  return note ? 'note:' + note : slotId;
}

/** @returns the slot id an old choice may have been saved under ('' for a tide's positional slot) */
function getCardArtLegacyId(slotId: string): string {
  return TIDE_SLOT.test(slotId) ? '' : slotId;
}

/** @param legacyId the old slot id to read when this key has nothing
 * @returns what is set on this card ({} when nothing) */
function getCardArtOf(map: unknown, cardId: string, legacyId = ''): CardArt {
  const clean = getCleanCardArt(map);
  return clean[cardId] || (legacyId ? clean[legacyId] : undefined) || {};
}

/** @param patch the parts to set; a part set to undefined is cleared @returns a new map */
function getCardArtWith(map: unknown, cardId: string, patch: Record<string, unknown>): CardArtMap {
  const result = getCleanCardArt(map);
  const merged: Record<string, unknown> = { ...(result[cardId] || {}) };
  for (const key of Object.keys(patch)) {
    if (patch[key] === undefined) delete merged[key];
    else merged[key] = patch[key];
  }
  const entry = getCleanEntry(merged);
  if (entry) result[cardId] = entry;
  else delete result[cardId];
  return result;
}

/** @returns a new map without this card ("Back to automatic") */
function getCardArtWithout(map: unknown, cardId: string): CardArtMap {
  const result = getCleanCardArt(map);
  delete result[cardId];
  return result;
}

/** The picture follows the pointer: dragging right by a tenth of the card shows ten points more of its left side.
 * @param move how far the pointer moved since the drag began, in px @param box the card's size in px */
function getDraggedPoint(start: Point, move: { dx: number; dy: number }, box: { width: number; height: number }) {
  if (!box.width || !box.height) return { x: start.x, y: start.y };
  return {
    x: getClamped(start.x - (move.dx / box.width) * PERCENT_MAX),
    y: getClamped(start.y - (move.dy / box.height) * PERCENT_MAX)
  };
}

/** The glyph moves with the pointer: dragging right by a tenth of the card moves it ten points right.
 * @param move how far the pointer moved since the drag began, in px @param box the card's size in px */
function getDraggedGlyph(
  start: { gx: number; gy: number },
  move: { dx: number; dy: number },
  box: { width: number; height: number }
) {
  if (!box.width || !box.height) return { gx: start.gx, gy: start.gy };
  return {
    gx: getClampedOffset(start.gx + (move.dx / box.width) * PERCENT_MAX),
    gy: getClampedOffset(start.gy + (move.dy / box.height) * PERCENT_MAX)
  };
}

/** @param fallback the slot's own glyph @returns the glyph to draw, or undefined for none */
function getCardGlyph(entry: CardArt, fallback: string | undefined): string | undefined {
  if (entry.glyph === 'none') return undefined;
  return entry.glyph || fallback;
}

if (typeof module !== 'undefined')
  module.exports = {
    getCleanCardArt,
    getCardArtKey,
    getCardArtLegacyId,
    getCardArtOf,
    getCardArtWith,
    getCardArtWithout,
    getDraggedPoint,
    getDraggedGlyph,
    getCardGlyph
  };
