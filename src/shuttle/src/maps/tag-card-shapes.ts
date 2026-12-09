// caps: none
// Shuttle (view-model): the Off Home's tag cards in the shapes the Home page already draws. Each card of the card table
// (bolts tag-cards.ts: Best guess and Contradictions, the cards a model fills on Local) is built from the
// findings of the job `tag-notes` (data: title, first, lines, paragraph, quote, date, status, author, path): the same
// card types, shapes and sizes as the mappers of Loom Personal, with the plain words of a note (title, first line,
// Open note) where a model used to write them.
// Every card carries `tagged: { card, tag, path, paths }`: the notes its It's done / Later / Never buttons edit
// (actions/tag-away.ts).
//   getTagContraCard(founds, now) -> the Contradictions slot's card (newest two notes, Open both), or null
//   getFeedCards(founds, now) -> all feed cards of the findings of one run
// Pure: no Obsidian, no DOM. Tested in Node: shuttle/test/maps/tag-card-shapes.test.js.
const { getClip, getSpokenDate } = require('../../../bolts/src/zones/zones.js');
const { getPlain } = require('../../../bolts/src/zones/zones.js');

const QUOTE_CHARS = 120;
const PAIR_COUNT = 2;

type Found = { id: string; data: Record<string, any> };

const getTitleOf = (noteData: Record<string, any>): string =>
  getPlain(String(noteData.title || noteData.basename || '').replace(/^\d{4}-\d{2}-\d{2}\s+/, ''));
const getTagged = (noteData: Record<string, any>, paths?: string[]) => ({
  card: noteData.card,
  tag: noteData.tag,
  path: noteData.path,
  paths: paths || [noteData.path]
});
const getOpen = (noteData: Record<string, any>, style: string, label = 'Open note') => ({
  id: 'open',
  label,
  style,
  path: noteData.path
});
const getDone = (style: string) => ({ id: 'done', label: "It's done", style });
const getWhen = (noteData: Record<string, any>, now: number): string =>
  noteData.date ? getSpokenDate(new Date(noteData.date + 'T12:00:00').getTime(), now) : '';

function getBase(found: Found, now: number, extra: Record<string, any>) {
  const { data: noteData } = found;
  const key = `tag:${noteData.card}:${noteData.path}`;
  return {
    id: key,
    key,
    moment: 'other',
    paths: [noteData.path],
    findings: [found.id],
    stamp: now,
    tagged: getTagged(noteData),
    ...extra
  };
}

// card id -> the builder of its feed card (Contradictions has its own, getTagContraCard)
const BUILDERS: Record<string, (found: Found, now: number) => Record<string, any>> = {
  decision: (found, now) =>
    getBase(found, now, {
      type: 'guess',
      shape: 'swept',
      size: 'narrow',
      source: 'Decisions',
      tag: 'Decision',
      quote: getClip(found.data.quote || found.data.first || getTitleOf(found.data), QUOTE_CHARS),
      sub: [getWhen(found.data, now), getTitleOf(found.data)].filter(Boolean).join(' · '),
      guess: false,
      actions: [getOpen(found.data, 'ink')]
    })
};

/** The Contradictions slot: the newest two tagged notes side by side; one note alone is an Open note card. */
function getTagContraCard(founds: Found[], now: number): Record<string, any> | null {
  if (!founds.length) return null;
  const [first, second] = founds;
  const paths = founds.slice(0, PAIR_COUNT).map((found) => found.data.path);
  const key = 'tag:conflict:' + paths.join('|');
  return {
    id: key,
    key,
    type: 'twonotes',
    moment: 'other',
    shape: 'plain',
    size: 'wide',
    source: 'Contradictions',
    tag: 'Two notes',
    title: second ? 'Two notes' : getTitleOf(first.data),
    sub: second ? `${getTitleOf(first.data)} and ${getTitleOf(second.data)}.` : first.data.first || '',
    rows: founds
      .slice(0, PAIR_COUNT)
      .map((found) => ({ kind: '', names: [getTitleOf(found.data)], paths: [found.data.path] })),
    actions: second
      ? [{ id: 'open-both', label: 'Open both', style: 'solid', paths }, getDone('line')]
      : [getOpen(first.data, 'solid'), getDone('line')],
    paths,
    findings: founds.slice(0, PAIR_COUNT).map((found) => found.id),
    stamp: now,
    tagged: getTagged(first.data, paths)
  };
}

function getFeedCards(founds: Found[], now: number): Record<string, any>[] {
  const cards: Record<string, any>[] = [];
  const getOfCard = (cardId: string) => founds.filter((found) => found.data.card === cardId).sort(getNewestFirst);
  const contra = getTagContraCard(getOfCard('conflict'), now);
  if (contra) cards.push(contra);
  for (const cardId of Object.keys(BUILDERS)) {
    const built = getOfCard(cardId)[0];
    if (built) cards.push(BUILDERS[cardId](built, now));
  }
  return cards;
}

const getNewestFirst = (first: Found, second: Found): number => second.data.mtime - first.data.mtime;

if (typeof module !== 'undefined') module.exports = { getTagContraCard, getFeedCards, getNewestFirst };
