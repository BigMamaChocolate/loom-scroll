// caps: none
// Tapestry (look): the card-look table, one row per card type (card.type) that differs from a plain card, with flags.
// The lists the home rules used to hold by hand are read off it, in today's order:
//   asks       -> ASKS_TYPES (card types that ask something of you)
//   feel       -> FEEL_TYPES (Look back and Thin notes, whatever their tags)
//   emptyLabel -> LABEL_TYPES (the card type behind an empty seat's label; EMPTY_LABEL_ORDER is the key order)
//   list       -> LIST_TYPES (card types that hold several notes as rows)
//   phoneFull  -> FULL_TYPES (card types that lean to the full body picture on the phone)
//   bareQuote  -> WH_BARE_QUOTE_TYPES (home-cards.ts: card types whose quote line goes without quote marks)
//   keepsButtonsWhenBare -> WH_BARE_KEEP (art/images.ts, in BARE_KEEP_ORDER: types that keep buttons with no body)
//   leavesNeeds -> NOT_NEEDS (home-look-slots-mid.ts, in LEAVES_NEEDS_ORDER: cards the other rows take)
//   parts      -> getPartsOf (card-parts.ts: the ordered part list a card of this type draws; default DEFAULT_PARTS)
//   fields     -> getFieldOf (the card fields a part reads, first present wins; field names only)
//   cardClass  -> getCardClassOf (the class token the card's article wears)
//   drawer     -> drawCard (home-cards.ts): the method that draws this card type, when it is not the plain path
// Rows with ids no mapper emits (next, capture, ask, screenshot, pipeline, task) carry only the flag they need.
// NO_DROP_KINDS and LOOK_CENTRED are keyed by seat part ids and are never derived from this table.
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/card-type-looks.test.js.

const { DEFAULT_PARTS } = require('./card-parts.ts');

type CardTypeLookRow = {
  id: string;
  asks?: true;
  feel?: true;
  phoneFull?: true;
  list?: true;
  bareQuote?: true;
  keepsButtonsWhenBare?: true;
  leavesNeeds?: true;
  /** The method drawCard calls for this card type; a type with none takes the plain path. */
  drawer?: 'drawShotCard' | 'drawTodosCard';
  /** The parts the card draws, in order; named only when the list is not DEFAULT_PARTS. */
  parts?: string[];
  /** The card fields a part reads, first present wins (field names only, never expressions). */
  fields?: Record<string, string[]>;
  /** The class token the card's article wears. */
  cardClass?: string;
  /** The empty-seat labels whose card type this is. */
  emptyLabel?: string[];
};

/** Row order is the order of ASKS_TYPES, then FEEL_TYPES / FULL_TYPES, then LIST_TYPES. */
const CARD_TYPE_LOOKS: CardTypeLookRow[] = [
  { id: 'task', asks: true, emptyLabel: ['Next task'] },
  { id: 'next', asks: true },
  { id: 'capture', asks: true, emptyLabel: ['Capture'] },
  { id: 'verbal', asks: true, emptyLabel: ['Verbal', 'Still open?'] },
  { id: 'ask', asks: true, emptyLabel: ['Best guess'] },
  { id: 'person', asks: true, emptyLabel: ['Person'] },
  { id: 'shot', asks: true, drawer: 'drawShotCard' },
  { id: 'screenshot', asks: true },
  { id: 'pipeline', asks: true },
  { id: 'resurfaced', bareQuote: true },
  { id: 'loop', asks: true, bareQuote: true, emptyLabel: ['Open loops'] },
  { id: 'recap', feel: true, phoneFull: true, leavesNeeds: true },
  { id: 'thin', feel: true, phoneFull: true, keepsButtonsWhenBare: true },
  { id: 'twonotes', list: true },
  { id: 'dealer', keepsButtonsWhenBare: true },
  {
    id: 'word',
    // (the word and its meaning follow the head; the meaning is the card's text, so there is no plain text part)
    parts: ['label', 'word', 'title', 'quote', 'pair', 'list', 'sub', 'actions', 'thoughts'],
    fields: { word: ['word'] },
    cardClass: 'wh-word-card',
    keepsButtonsWhenBare: true,
    leavesNeeds: true
  },
  { id: 'filler', keepsButtonsWhenBare: true },
  { id: 'explain', keepsButtonsWhenBare: true, leavesNeeds: true },
  { id: 'handme', leavesNeeds: true },
  { id: 'contra', leavesNeeds: true },
  { id: 'quote', leavesNeeds: true },
  { id: 'todos', drawer: 'drawTodosCard', parts: ['label', 'rows'], fields: { rows: ['todos'] } }
];

/** The order of the empty-seat labels in LABEL_TYPES (it follows no one table order: Verbal and Still open? share a
 *  type, and Open loops comes before Person). */
const EMPTY_LABEL_ORDER = ['Next task', 'Capture', 'Verbal', 'Still open?', 'Open loops', 'Person', 'Best guess'];

/** The order of WH_BARE_KEEP and of NOT_NEEDS: neither follows the table's row order (word and explain swap places). */
const BARE_KEEP_ORDER = ['thin', 'dealer', 'word', 'filler', 'explain'];
const LEAVES_NEEDS_ORDER = ['handme', 'contra', 'explain', 'quote', 'word', 'recap'];

type LookFlag = 'asks' | 'feel' | 'phoneFull' | 'list' | 'bareQuote' | 'keepsButtonsWhenBare' | 'leavesNeeds';

/** The ids of the rows with the flag, in table order, or in the given order when there is one. */
function getTypesWith(flag: LookFlag, order?: string[]): string[] {
  const ids = CARD_TYPE_LOOKS.filter((row) => row[flag]).map((row) => row.id);
  return order ? order.filter((typeId) => ids.includes(typeId)) : ids;
}

/** The drawer method of a card type, or '' when it takes the plain path. */
function getDrawerOf(type: string): string {
  return CARD_TYPE_LOOKS.find((row) => row.id === type)?.drawer || '';
}

/** The ordered part list of a card type: its record's, or the plain card's. */
function getPartsOf(type: string): string[] {
  return CARD_TYPE_LOOKS.find((row) => row.id === type)?.parts || DEFAULT_PARTS;
}

/** The class token a card type's article wears, or '' when it has none. */
function getCardClassOf(type: string): string {
  return CARD_TYPE_LOOKS.find((row) => row.id === type)?.cardClass || '';
}

/** The card fields each part of a type reads (empty when the record names none). */
function getFieldsOf(type: string): Record<string, string[]> {
  return CARD_TYPE_LOOKS.find((row) => row.id === type)?.fields || {};
}

/** The first of the named fields the card has a value for, or ''. */
function getFieldOf(card: any, names: string[]): string {
  const name = names.find((one) => card[one]);
  return name ? card[name] : '';
}

/** Empty-seat label -> card type, keys in EMPTY_LABEL_ORDER. */
function getLabelTypes(): Record<string, string> {
  const types: Record<string, string> = {};
  for (const label of EMPTY_LABEL_ORDER) {
    const row = CARD_TYPE_LOOKS.find((one) => (one.emptyLabel || []).includes(label));
    if (row) types[label] = row.id;
  }
  return types;
}

if (typeof module !== 'undefined')
  module.exports = {
    CARD_TYPE_LOOKS,
    EMPTY_LABEL_ORDER,
    BARE_KEEP_ORDER,
    LEAVES_NEEDS_ORDER,
    getTypesWith,
    getLabelTypes,
    getDrawerOf,
    getPartsOf,
    getCardClassOf,
    getFieldsOf,
    getFieldOf
  };
