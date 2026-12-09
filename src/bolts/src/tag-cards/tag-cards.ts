// caps: none
// Bolts (pure): the AI-Off Home's table "card -> tag": which tag feeds each card, its default, and the words of a card
// whose tag no note carries. Only the cards a model fills on Local are tag-fed (Best guess and Contradictions); every
// other card is filled by its rule job with the AI Off, as on Local.
// CARD_IDS = the cards in Home's order; CARD_LABELS = the label Home gives each card's slot (card id by label).
// getCleanCardTags(raw) -> { [cardId]: tag }: the saved setting cleaned (no #, lower case, spaces as dashes), every
//   card present, a missing or empty one at its default, an unknown card dropped
// getCardIdOfLabel(label) -> the card id of a slot label ('' for a label that is no tag card)
// getEmptyCardLine(label, table) -> "Add #tag to a note to fill this." for a tag card's slot label, else null
// getEmptyCardSample(label) -> the made-up example its empty seat shows (under the pill "Sample"), else null
// Tested in Node (test/tag-cards/tag-cards.test.js).

const DEFAULT_TAGS: Record<string, string> = {
  decision: 'decision',
  conflict: 'conflict'
};
const CARD_IDS: string[] = Object.keys(DEFAULT_TAGS);

// the slot labels Home's recipes give (home-look-slots-*.ts); the second Word slot reads #wotd by its own card id
const CARD_LABELS: Record<string, string> = {
  'Best guess': 'decision',
  Contradictions: 'conflict'
};

// the sample a tag card's empty seat shows (user, 2026-11-18): a made-up example, nothing is written to the vault
const SAMPLES: Record<string, string> = {
  decision: 'Keep Fridays meeting-free.',
  conflict: '"Save more" vs "Book the trip"'
};

const HASHES = /^#+/;
const SPACES = /\s+/g;

const getCleanTag = (raw: unknown): string =>
  typeof raw === 'string' ? raw.trim().replace(HASHES, '').trim().replace(SPACES, '-').toLowerCase() : '';

function getCleanCardTags(raw: unknown): Record<string, string> {
  const saved = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const table: Record<string, string> = {};
  for (const cardId of CARD_IDS) table[cardId] = getCleanTag(saved[cardId]) || DEFAULT_TAGS[cardId];
  return table;
}

const getCardIdOfLabel = (label: string): string =>
  Object.prototype.hasOwnProperty.call(CARD_LABELS, label) ? CARD_LABELS[label] : '';

function getEmptyCardLine(label: string, table: unknown): string | null {
  const cardId = getCardIdOfLabel(label);
  return cardId ? `Add #${getCleanCardTags(table)[cardId]} to a note to fill this.` : null;
}

/** @returns the sample text of a tag card's slot label, or null (a label that is no tag card) */
function getEmptyCardSample(label: string): string | null {
  const cardId = getCardIdOfLabel(label);
  return cardId ? SAMPLES[cardId] : null;
}

if (typeof module !== 'undefined')
  module.exports = { CARD_IDS, DEFAULT_TAGS, getCleanCardTags, getCardIdOfLabel, getEmptyCardLine, getEmptyCardSample };
