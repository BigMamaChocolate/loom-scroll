// caps: none
// Tapestry (view): Home, the card language (user, 2026-11-10: "lock down a card language: which cards get art, which
// get the text box, which get a coloured background"). ONE rule module, asked by today's rows and the tides, desktop
// and phone. One question decides a card's look, "what kind of thing is it?", first match wins:
//   asks   a task, Capture, a person, Sort this note...  coloured background, no picture
//   media  song, video, game, film...                     dark plain card, its own picture inset, never Art
//   words  quote, idea, thought (up to 400 characters)    text box: the bright tone, no picture
//   feel   memory, photo, place, art, Look back, Thin     Art behind the words, in a part that is not wide
//   other  any other tag, long ideas                      dark plain card
// And one question decides what a part can hold, from its own shape: wide (width / height >= 1.6) never has a
// background picture or stand-in Art; tall (height / width >= 1.2) is the first seat for art. The two ratios are the
// only numbers. The tag families are shuttle's (tag-lean.ts); this adds the shapes. Design laws: the card-language
// rules. getPartShape(rect, total?, platform?) -> 'wide' | 'tall' | 'even' (the phone is never wide: a named
// exception) getCardKind(card) -> the kind
//   getLabelKind(label) -> the kind of an empty card seat, by its label (its sample wears that kind's look)
//   canWearArt({ kind, shape, isStandIn?, isArtChosen? }) -> whether a background picture may show
//   getSeating(parts, cards) -> for each part, the index of the card it holds (-1 for none)
//   getTileArt(shape, platform) -> whether a part with no card wears an Art picture
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-card-language-*.test.js.
const { getTagLean } = require('../../../shuttle/src/home/tag-lean.ts');
const { getTypesWith, getLabelTypes } = require('./card-type-looks.ts');

const WIDE_RATIO = 1.6;
const TALL_RATIO = 1.2;
/** Words up to this long are a text box (shuttle's TEXTBOX_MAX_CHARS: a text box holds a short thought). */
const WORDS_MAX_CHARS = 400;
/** Card types that ask something of you (today's rows). */
const ASKS_TYPES: string[] = getTypesWith('asks');
/** Card types that are Look back and Thin notes, whatever their tags; the same two by label when empty. */
const FEEL_TYPES: string[] = getTypesWith('feel');
const FEEL_LABELS = ['Look back', 'Thin notes'];

/** The card type behind an empty seat's label, for the kinds the table names (Asks): Next task, Capture, Verbal, Open
 *  loops, People, and Best guess (a question). Any other label has no type. */
const LABEL_TYPES: Record<string, string> = getLabelTypes();

type Shape = 'wide' | 'tall' | 'even';
type Kind = 'asks' | 'media' | 'words' | 'feel' | 'other';
type KindCard = { type?: string; label?: string; leanTags?: string[]; isQuote?: boolean; text?: string };

/** A part's shape from its own width and height; a full-width part (`w` 'full') takes `total`, the feed's width. */
function getPartShape(
  rect: { w: number | string; h: number | string },
  total = 0,
  platform: 'desktop' | 'phone' = 'desktop'
): Shape {
  const width = typeof rect.w === 'number' ? rect.w : total,
    height = Number(rect.h) || 0;
  if (!width || !height) return 'even';
  // (the phone exception, user 2026-11-10: parts squeezed to the screen width are not wide; the wide rule is desktop's)
  if (platform !== 'phone' && width / height >= WIDE_RATIO) return 'wide';
  return height / width >= TALL_RATIO ? 'tall' : 'even';
}

const isAsks = (card: KindCard): boolean =>
  ASKS_TYPES.includes(card.type || '') ||
  (card.leanTags || []).some((tag) => tag.replace(/^#/, '').toLowerCase() === 'task');

const isFeel = (card: KindCard, lean: string): boolean =>
  lean === 'full' || FEEL_TYPES.includes(card.type || '') || FEEL_LABELS.includes(card.label || '');

/** What kind of thing a card is: the first row of the table that matches. */
function getCardKind(card: KindCard): Kind {
  const lean = getTagLean(card.leanTags || []);
  if (isAsks(card)) return 'asks';
  if (lean === 'media') return 'media';
  if (card.isQuote) return 'words';
  if (lean === 'textbox') return (card.text || '').length <= WORDS_MAX_CHARS ? 'words' : 'other';
  return isFeel(card, lean) ? 'feel' : 'other';
}

/** What kind a card seat is by its label alone (an empty seat's sample is drawn in this kind's look). */
function getLabelKind(label: string): Kind {
  const type = Object.prototype.hasOwnProperty.call(LABEL_TYPES, label) ? LABEL_TYPES[label] : undefined;
  return getCardKind({ label, type });
}

/** Whether a part of this shape can seat a background picture. */
const isArtPart = (shape: Shape): boolean => shape !== 'wide';

type ArtAsk = { kind: Kind; shape: Shape; isStandIn?: boolean; isArtChosen?: boolean; isTides?: boolean };

/** Whether a card may have a background picture here. A picture the user chose stays (they chose it); media never has
 *  a background, only its own picture inset; asks and words never wear a stand-in; nothing wears one in a wide part,
 *  except in the tides (the scroll), where a wide part may (user, 2026-11-15; the phone has no wide parts). */
function canWearArt({ kind, shape, isStandIn, isArtChosen, isTides }: ArtAsk): boolean {
  if (kind === 'media') return false;
  if (isArtChosen) return true;
  if (kind === 'asks') return false;
  if (kind === 'words' && isStandIn) return false;
  return !!isTides || isArtPart(shape);
}

type DressPart = { id: string; art?: unknown };

/** A today row's card part held to the language, once its place is known: the stand-in Art behind its words is taken
 *  off when it may not wear one (it keeps its own tone: words on it). A part that is only a picture (no words over it)
 *  is not a background and is left alone. */
function getDressedPart<T extends DressPart>(part: T, shape: Shape): T {
  if (!part.art) return part;
  return canWearArt({ kind: getCardKind({ type: part.id }), shape, isStandIn: true })
    ? part
    : { ...part, art: undefined };
}

/** Whether a part with no card wears an Art picture: the phone in any part that is not wide; the desktop only in a tall
 *  part (its even and wide parts keep their symbol tile). */
const getTileArt = (shape: Shape, platform: 'desktop' | 'phone'): boolean =>
  platform === 'phone' ? shape !== 'wide' : shape === 'tall';

type SeatPart = { shape: Shape; isTextBox?: boolean; w?: number };
type SeatCard = { kind: Kind; hasArt?: boolean };
const SHAPE_ORDER: Record<Shape, number> = { tall: 0, even: 1, wide: 2 };
/** A part narrower than this sets words one or two to a line at the card's fixed type size (user, 2026-11-10: "under
 *  about 340 px wide"; finding 18). Words move to a wider free part; the type size never changes. */
const MIN_WORDS_WIDTH = 340;

/** The part a words card is seated in: the text box part, unless it is narrower than MIN_WORDS_WIDTH and a free part
 *  that wide exists; then the widest one (a wide-shaped part first: it cannot wear art anyway). The text box part's own
 *  width is unknown (undefined) -> it keeps its words. */
function getWordsPart(parts: SeatPart[], box: number, free: number[]): number {
  const getWidth = (slot: number): number => parts[slot].w ?? 0;
  if (!parts[box].w || parts[box].w >= MIN_WORDS_WIDTH) return box;
  const roomy = free.filter((slot) => getWidth(slot) >= MIN_WORDS_WIDTH);
  if (!roomy.length) return box;
  const getWidest = (first: number, second: number) =>
    SHAPE_ORDER[parts[second].shape] - SHAPE_ORDER[parts[first].shape] || getWidth(second) - getWidth(first);
  return roomy.sort(getWidest)[0];
}

/** The seating of a tide's cards in its parts: a words card in the text box part; art cards in tall parts first, then
 *  even ones, a wide one last (it draws as words); media cards in a part that is not wide when one is free; the rest in
 *  what is left, wide parts first. Never a part twice. atPart[part] is the card index, -1 for none (a tile). */
function getSeating(parts: SeatPart[], cards: SeatCard[]): number[] {
  const atPart = parts.map(() => -1),
    free = (): number[] => parts.map((_, slot) => slot).filter((slot) => atPart[slot] < 0),
    left = cards.map((_, slot) => slot),
    take = (wanted: (card: SeatCard) => boolean): number[] => {
      const slots = left.filter((slot) => wanted(cards[slot]));
      left.splice(0, left.length, ...left.filter((slot) => !slots.includes(slot)));
      return slots;
    },
    makeSeat = (slots: number[], order: number[]) => {
      for (const part of order) {
        const card = slots.shift();
        if (card === undefined) return;
        atPart[part] = card;
      }
      left.push(...slots);
    },
    box = parts.findIndex((part) => part.isTextBox);
  if (box >= 0)
    makeSeat(take((card) => card.kind === 'words' && !card.hasArt).slice(0, 1), [getWordsPart(parts, box, free())]);
  const getByShape = (first: number, second: number) =>
      SHAPE_ORDER[parts[first].shape] - SHAPE_ORDER[parts[second].shape],
    isNotBox = (slot: number) => !parts[slot].isTextBox;
  // (art: tall first, then even, then wide; the text box part only when nothing else is left)
  makeSeat(
    take((card) => !!card.hasArt && card.kind !== 'media'),
    [...free().filter(isNotBox).sort(getByShape), ...free().filter((slot) => !isNotBox(slot))]
  );
  makeSeat(
    take((card) => card.kind === 'media'),
    [
      ...free()
        .filter(isNotBox)
        .sort((first, second) => getByShape(second, first))
        .filter((slot) => parts[slot].shape !== 'wide'),
      ...free().filter((slot) => parts[slot].shape === 'wide')
    ]
  );
  const rest = left.slice().sort((first, second) => first - second);
  left.length = 0;
  makeSeat(rest, [
    ...free().filter((slot) => parts[slot].shape === 'wide'),
    ...free().filter((slot) => parts[slot].shape !== 'wide')
  ]);
  return atPart;
}

if (typeof module !== 'undefined')
  module.exports = {
    WIDE_RATIO,
    ASKS_TYPES,
    FEEL_TYPES,
    LABEL_TYPES,
    TALL_RATIO,
    MIN_WORDS_WIDTH,
    getPartShape,
    getCardKind,
    getLabelKind,
    isArtPart,
    canWearArt,
    getDressedPart,
    getTileArt,
    getSeating
  };
