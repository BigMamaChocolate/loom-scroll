// caps: none
// Shuttle feed (view-model side): one note is never two cards. A model "Best guess" card, or a "Thin notes" card, is
// left out when a tag card (a card with `tagged`: the person's own tag) already shows one of its notes. Pure: the list
// handed in is not changed.
// getCardsWithoutRepeatedNotes(cards) -> the cards, less the model and thin-note cards about a note a tag card shows
// kit requires (dev/tools/to-modules.js)

type FeedCard = { type?: string; paths?: string[]; tagged?: unknown };

const REPEAT_TYPES = ['guess', 'thin'];

/** @returns {object[]} the cards, less each model Best guess or Thin notes card that shares a note with a tag card */
function getCardsWithoutRepeatedNotes(cards: FeedCard[]): FeedCard[] {
  const shown = new Set(cards.filter((card) => card.tagged).flatMap((card) => card.paths ?? []));
  if (!shown.size) return cards;
  const isRepeat = (card: FeedCard): boolean =>
    !card.tagged && REPEAT_TYPES.includes(card.type ?? '') && (card.paths ?? []).some((path) => shown.has(path));
  return cards.filter((card) => !isRepeat(card));
}

if (typeof module !== 'undefined') module.exports = { getCardsWithoutRepeatedNotes };
