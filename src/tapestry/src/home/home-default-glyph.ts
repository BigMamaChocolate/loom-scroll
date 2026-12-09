// caps: none
// Tapestry (view): Home, the phone's default line-art glyph. A phone card that shows no picture and whose slot gives no
// glyph of its own would be a blank area above its words; it gets one of the existing symbols (art/look-symbols.ts:
// nothing new is drawn). A fixed kind -> glyph map covers the kinds the Home has; a kind with no entry (a tide card)
// takes one by a hash of its key, so it is the same on every redraw and day, and neighbouring cards differ. The card's
// own choice (settings.cardArt) and the slot's own symbol win over this: the caller asks only when it has neither.
// Pure: names in, a name out. Tested in Node: tapestry/test/home/home-default-glyph.test.js.
const { LOOK_SYMBOL_NAMES } = require('../art/look-symbols.ts');

/** The glyph of each card kind or slot id the Home has. */
const DEFAULT_GLYPH_BY_KIND: Record<string, string> = {
  now: 'crescent',
  next: 'sunburst',
  since: 'venn',
  recap: 'venn',
  capture: 'rosette',
  meeting: 'rosette',
  handme: 'compass',
  quote: 'twin',
  word: 'rosette',
  explain: 'rosette',
  person: 'halo',
  loop: 'twin',
  // (two overlapping rings; not 'twin', which the Two notes slot draws placed, where the phone hides it)
  twonotes: 'venn'
};

/** Parts that never get a default glyph: the pictures and the screenshot card (its thumbnail). The Two notes card
 *  (contra) gets one like every other card: its words sit low on the phone, so nothing runs across its art. */
const NO_DEFAULT = new Set(['shot', 'port', 'lead', 'sync', 'foot', 'circle']);

/** The glyphs a hash may pick: the gate is left out, being drawn tall (232 px on a tall card), so it only sits where a
 *  card names it. */
const HASHED_GLYPHS = LOOK_SYMBOL_NAMES.filter((name: string) => name !== 'gate');

const HASH_MULTIPLIER = 31;

/** @returns a stable whole number for the text */
function getTextHash(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * HASH_MULTIPLIER + char.charCodeAt(0)) % Number.MAX_SAFE_INTEGER;
  return hash;
}

/** @param card the card's kind (or slot id) and a key that is stable for it (its id)
 *  @returns the name of the symbol the card draws by default */
function getDefaultGlyph(card: { kind?: string; key?: string }): string {
  const mapped = card.kind ? DEFAULT_GLYPH_BY_KIND[card.kind] : undefined;
  if (mapped) return mapped;
  return HASHED_GLYPHS[getTextHash(card.key || card.kind || '') % HASHED_GLYPHS.length];
}

/** @param part the slot as the phone draws it; card the card in it (or none)
 *  @returns the part with the default glyph as its symbol when it has none and may have one, else the part itself */
function withDefaultGlyph<Part extends { id: string; symbol?: string; source?: { kind: string } }>(
  part: Part,
  card?: { id?: string; type?: string }
): Part {
  // (the dotted "Add more projects" card is plain: a dotted edge and its words, no line art)
  if (part.symbol || NO_DEFAULT.has(part.id) || part.source?.kind === 'add-project') return part;
  return { ...part, symbol: getDefaultGlyph({ kind: card?.type ?? part.id, key: card?.id ?? part.id }) };
}

if (typeof module !== 'undefined') module.exports = { getDefaultGlyph, withDefaultGlyph, DEFAULT_GLYPH_BY_KIND };
