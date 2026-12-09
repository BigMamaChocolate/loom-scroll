// caps: none
// Shuttle (look): the card-type table, one row per card type (card.type). The feed look (name, source, short, shape,
// usual colour, outline) and the default feed order are read off it by look-data.ts and page-order.ts, so a type is
// added or changed here and nowhere else. Rows with only an id are emitted types with no feed look or default place.
// The "Sort this note?" card keeps its look in look-sort.ts, joined on after.
// CARD_TYPES -> [{ id, look?, order? }], in the order the feed looks were listed before this table.

type CardTypeLook = {
  name: string;
  source: string;
  short: string;
  shape: string;
  usual: string;
  outline?: true;
};
type CardType = { id: string; look?: CardTypeLook; order?: number };

const CARD_TYPES: CardType[] = [
  {
    id: 'meeting',
    order: 0,
    look: { name: 'An event, filed', source: 'Events', short: 'Events', shape: 'plain', usual: 'paper' }
  },
  {
    id: 'recap',
    order: 1,
    look: { name: 'Recap', source: 'Kit · recap', short: 'Recap', shape: 'pill', usual: 'panel' }
  },
  {
    id: 'verbal',
    order: 2,
    look: { name: 'Something you said', source: 'Kit · open loops', short: 'Verbal', shape: 'plain', usual: 'teal' }
  },
  {
    id: 'loop',
    order: 3,
    look: { name: 'Open loop', source: 'Kit · open loops', short: 'Open loops', shape: 'plain', usual: 'panel' }
  },
  {
    id: 'resurfaced',
    order: 4,
    look: {
      name: 'Resurfaced open loop',
      source: 'Kit · open loops',
      short: 'Resurfaced',
      shape: 'plain',
      usual: 'teal'
    }
  },
  {
    id: 'handme',
    order: 5,
    look: { name: 'Hand me one', source: 'Tasks', short: 'Tasks', shape: 'roundEnd', usual: 'panel' }
  },
  {
    id: 'dealer',
    order: 6,
    look: { name: 'One card', source: 'Cards', short: 'Cards', shape: 'frame', usual: 'teal' }
  },
  {
    id: 'guess',
    order: 7,
    look: { name: 'Best guess', source: 'Kit · ask', short: 'Ask', shape: 'swept', usual: 'second' }
  },
  {
    id: 'contra',
    order: 8,
    look: {
      name: 'Two notes disagree',
      source: 'Kit · contradictions',
      short: 'Contradictions',
      shape: 'plain',
      usual: 'panel'
    }
  },
  {
    id: 'draft',
    order: 9,
    look: { name: 'A draft answer', source: 'Answer Bank', short: 'Answer Bank', shape: 'speech', usual: 'panel' }
  },
  {
    id: 'twonotes',
    order: 10,
    look: { name: 'One note or two?', source: 'Note pipeline', short: 'Pipeline', shape: 'plain', usual: 'panel' }
  },
  {
    id: 'thread',
    order: 11,
    look: { name: 'A thread', source: 'Threads', short: 'Threads', shape: 'plain', usual: 'second' }
  },
  {
    id: 'thin',
    order: 12,
    look: {
      name: 'Thin note, wants more',
      source: 'Kit · thin notes',
      short: 'Thin notes',
      shape: 'arch',
      usual: 'paper',
      outline: true
    }
  },
  {
    id: 'explain',
    order: 13,
    look: { name: 'Learning explainer', source: 'Kit · learning', short: 'Learning', shape: 'leaf', usual: 'panel' }
  },
  {
    id: 'quote',
    order: 14,
    look: { name: 'A quote', source: 'Notes · quotes', short: 'Quotes', shape: 'plain', usual: 'panel' }
  },
  {
    id: 'person',
    order: 15,
    look: { name: 'Person', source: 'Kit · people', short: 'People', shape: 'circle', usual: 'paper' }
  },
  { id: 'shot' },
  { id: 'word' },
  { id: 'todos' },
  { id: 'project-idea' },
  { id: 'forgotten' }
];

if (typeof module !== 'undefined') module.exports = { CARD_TYPES };
