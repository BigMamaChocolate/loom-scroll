// caps: none
// Tapestry (view): Home: which cards of a tide wear an Art folder picture, full body (user, 2026-11-09: "full art
// cards don't show up enough", phone and desktop). One rule for both:
//   - every full family card (memory, photo, place, art, philosophy, travel: shuttle tag-lean.ts) that has no picture
//     of its own is dealt one, up to MAX_FULL_ART full art cards a tide (its own picture counts as one);
//   - a tide with no full art card at all gets one on its first card that is neither media family nor text box family;
//   - media and text box cards never wear one.
// A card's own picture is a full art card on the desktop (the card sits on it), but on the phone only a full family
// card's is (a plain card's own picture sits inset). A short folder deals no more cards than it has pictures.
// Pure: no Obsidian, no DOM.
//   getArtSlots(tide, { isLean, deckSize }) -> the indexes in the tide of the cards to deal a picture
// Tested in Node: tapestry/test/home/home-tides-art-slots.test.js.
const { getTagLean } = require('../../../shuttle/src/home/tag-lean.ts');

const MAX_FULL_ART = 2;

type SlotCard = { leanTags?: string[]; isQuote?: boolean; pic?: { path?: string } };

const hasPicture = (card: SlotCard): boolean => !!(card.pic && card.pic.path);

function getArtSlots(tide: SlotCard[], options: { isLean: boolean; deckSize: number }): number[] {
  const leans = tide.map((card) => (card.isQuote ? 'textbox' : getTagLean(card.leanTags || []))),
    isOwnArt = (card: SlotCard, slot: number) =>
      hasPicture(card) && (options.isLean ? leans[slot] === 'full' : leans[slot] !== 'media'),
    slots: number[] = [],
    getRoom = () => MAX_FULL_ART - tide.filter(isOwnArt).length - slots.length;
  tide.forEach((card, slot) => {
    if (leans[slot] === 'full' && !hasPicture(card) && getRoom() > 0 && slots.length < options.deckSize)
      slots.push(slot);
  });
  if (!slots.length && !tide.some(isOwnArt) && options.deckSize > 0) {
    const first = tide.findIndex(
      (card, slot) => leans[slot] !== 'media' && leans[slot] !== 'textbox' && !hasPicture(card)
    );
    if (first >= 0) slots.push(first);
  }
  return slots;
}

if (typeof module !== 'undefined') module.exports = { getArtSlots, MAX_FULL_ART };
