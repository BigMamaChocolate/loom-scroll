// caps: none
// Shuttle: the rows of the Off Home's Tags settings page: one per tag-fed card (Best guess, Contradictions), with the
// name Home gives the card, a line on what it shows, its tag now and its default.
// getCardTagRows(raw) -> [{ cardId, name, shows, tag, placeholder }]
// (tag, placeholder with no #); getCardTagsSaved(raw, cardId, text) -> the table to save with that card's tag
// changed (cleaned).
// Tested in Node: shuttle/test/home/card-tag-rows.test.js.
const { CARD_IDS, DEFAULT_TAGS, getCleanCardTags } = require('../../../bolts/src/tag-cards/tag-cards.ts');

// the card names Home shows (tapestry home-look-slots-*.ts)
const NAMES: Record<string, string> = {
  decision: 'Best guess',
  conflict: 'Contradictions'
};

// one short line each: what the card shows once a note carries its tag (tag-card-shapes.ts)
const SHOWS: Record<string, string> = {
  decision: 'Shows your newest note with this tag as a best guess.',
  conflict: 'Shows your two newest notes with this tag side by side.'
};

function getCardTagRows(raw: unknown) {
  const table = getCleanCardTags(raw);
  return (CARD_IDS as string[]).map((cardId) => ({
    cardId,
    name: NAMES[cardId],
    shows: SHOWS[cardId],
    tag: table[cardId],
    placeholder: DEFAULT_TAGS[cardId]
  }));
}

const getCardTagsSaved = (raw: unknown, cardId: string, text: string): Record<string, string> =>
  getCleanCardTags({ ...getCleanCardTags(raw), [cardId]: text });

if (typeof module !== 'undefined') module.exports = { getCardTagRows, getCardTagsSaved };
