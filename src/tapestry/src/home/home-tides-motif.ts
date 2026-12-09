// caps: none
// Tapestry (view): Home: one tide drawn as its Motif (design law 67, the Runner; the Pattern deals it:
// home-tides-pattern.ts). The Motif is laid out at the feed's width (art/look-motif-board.ts); the tide's cards go in
// its card parts (the part dressed as an Information card first, then the picture, gradient, motif and tonal ones, each
// in reading order), the card part left over and every circle show a tonal tile with its symbol . A text
// box with no picture is the bright card (tone stone); a card with a picture sits on it, and only the first picture in
// the Motif is full colour (one lead per band). Each part keeps its outline and bites (`motif`) for its mask. Returns
// null when the Motif cannot hold the cards at this width, and the tide is drawn as plain boxes.
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tides-motif.test.js.
const { getSpareParts, getStretchedBoard } = require('../art/look-motif-board.ts');
const { getTideBackdrop, getTideThumb } = require('./home-tides-thumb.ts');
const { getEvenSafe, getShownWidth, placeVideoCards } = require('./home-tides-video.ts');
const { PHONE_CORNER } = require('./home-look-phone.ts');
const { canShapeHold } = require('./home-phone-motif-rules.ts');
const { getKnownMainH } = require('./home-phone-main-card-rules.ts');
const {
  getMotifSeating,
  hasTextBoxCard,
  getAlignedBoxSafe,
  getMeetsTextBox,
  getFacingOutline,
  getPartnerTones,
  isPlainSizeOk
} = require('./home-phone-motif-assign.ts');
const { getTagLean } = require('../../../shuttle/src/home/tag-lean.ts');
const { getLinedSeating, isSetInPart } = require('./home-tides-words-lined.ts');
const { MAX_FULL_ART } = require('./home-tides-art-slots.ts');
const { canWearArt, getCardKind, getPartShape, getSeating, getTileArt } = require('./home-card-language.ts');
import type { Part } from '../types/look-pack';

type Platform = 'desktop' | 'phone';
type TideCard = { id: string; text?: string; notes?: unknown[]; pic?: { path: string; href?: string } };
type MotifShape = { path: string; holes: { x: number; y: number; r: number }[] };
type Room = { x: number; y: number; w: number; h: number };
/** A room of the board as the part sees it: from the part's own top left. */
const getRoomIn = (room: Room, rect: Room): Room => ({ x: room.x - rect.x, y: room.y - rect.y, w: room.w, h: room.h });
type VideoBox = { x: number; y: number; w: number; h: number; words: number };
// (isMedia + video: a liked video's media card, its 16:9 box inset in the shape: home-tides-video.ts)
type MotifTidePart = Part & { line?: string; picKey?: string; motif?: MotifShape; isMedia?: boolean; video?: VideoBox };
type MotifRow = { key: string; parts: MotifTidePart[]; contentH: number; padBottom: number; motif: string };
type Hold = { card: TideCard; video?: VideoBox; isThumb?: boolean };
/** The platform a row is laid out for and, on the phone, the main height its card parts are. */
type Setting = { platform: Platform; mainH?: number };
type MotifOptions = {
  motif: string;
  platform: Platform;
  total: number;
  tide: number;
  padBottom: number;
  grow?: number;
  pool?: string[];
  mainH?: number;
};

const KIND_ORDER = ['information', 'picture', 'gradient', 'motif', 'tonal'];
const TEXT_BOX = 'text box';
const BRIGHT_TONE = 'stone';
const PLAIN_TONE = 's2';
const TILE_TONE = 'tonal';
const SYMBOLS = ['sunburst', 'halo', 'rosette', 'compass', 'gate', 'venn'];
const ID_PREFIX = 'motif-';
/** The gate is 196 px tall and a symbol keeps 20 px from its tile's edge (numbers.md), so it needs a tile 236 tall. */
const GATE_MIN_HEIGHT = 236;

/** The symbol of the tile at `index` (the six in turn); a tile too short for the gate (a circle) takes the next one. */
function getTileSymbol(index: number, height: number): string {
  const symbol = SYMBOLS[index % SYMBOLS.length];
  return symbol === 'gate' && height < GATE_MIN_HEIGHT ? SYMBOLS[(index + 1) % SYMBOLS.length] : symbol;
}

/** The card parts in the order cards fill them: by kind, then top to bottom, left to right. */
function orderCardParts(parts: any[]): any[] {
  return parts
    .filter((part) => part.isCard)
    .sort(
      (first, second) =>
        KIND_ORDER.indexOf(first.kind) - KIND_ORDER.indexOf(second.kind) ||
        first.rect.y - second.rect.y ||
        first.rect.x - second.rect.x
    );
}

/** A part's safe area from the part's own top left; a liked video's has equal insets left and right (one content box
 *  for the picture, title and buttons: getEvenSafe). */
function getPartSafe(part: any, isEven: boolean) {
  const safe = { x: part.safe.x - part.rect.x, y: part.safe.y - part.rect.y, w: part.safe.w, h: part.safe.h };
  return isEven && typeof part.rect.w === 'number' ? getEvenSafe(safe, shownWidths.get(part) ?? part.rect.w) : safe;
}

/** How wide each part of the row's board really shows (home-tides-video.ts getShownWidth), kept by part. */
const shownWidths = new WeakMap<object, number>();
/** The desktop gap between cards (rules\numbers.md: 20 px). */
const GAP = 20;
function makeShownWidths(parts: any[]): void {
  const cards = parts.filter((part) => !part.isCircle).map((part) => part.rect);
  for (const part of parts)
    if (part.safe && typeof part.rect.w === 'number')
      shownWidths.set(
        part,
        getShownWidth(
          part.rect,
          { x: 0, y: part.safe.y - part.rect.y, w: part.safe.w, h: part.safe.h },
          { others: cards.filter((rect) => rect !== part.rect), gutter: GAP }
        )
      );
}

/** A card's part: its card in the Motif's shape, on its picture or on the plain (or, for a text box, bright) tone. */
function getCardPart(hold: Hold, part: any, common: Pick<Part, 'id' | 'group' | 'rect' | 'r'>): MotifTidePart {
  const { card, video, isThumb } = hold,
    isMedia = !!video || !!isThumb, // (a liked video: the desktop inset box, or the phone's thumbnail inside the card)
    path = getTideBackdrop(card) || undefined; // (a liked video's picture is a thumbnail, not the background)
  return {
    ...common,
    source: { kind: 'card', cardId: card.id },
    tone: path ? 'pic' : part.name === TEXT_BOX && !isMedia ? BRIGHT_TONE : PLAIN_TONE,
    ...(isMedia ? { isMedia: true } : {}),
    ...(video ? { video } : {}),
    radius: '0',
    motif: {
      path: part.path,
      holes: part.holes,
      safe: getPartSafe(part, !!video),
      // (the words room below a top-left circle: a liked video's box keeps its own even safe area)
      ...(part.words && !video ? { words: getRoomIn(part.words, part.rect) } : {})
    },
    line: card.text,
    picKey: path,
    art: path ? { cardId: 'art:' + path } : undefined
  };
}

/** A part with no card (a circle, a card part left over): a tonal tile with its symbol. */
function getTilePart(
  part: any,
  common: Pick<Part, 'id' | 'group' | 'rect' | 'r'>,
  look: { index: number; picture?: string }
): MotifTidePart {
  const shape = part.isCircle ? {} : { radius: '0', motif: { path: part.path, holes: part.holes } },
    tile = {
      ...common,
      source: { kind: 'tile' as const },
      tileSymbol: getTileSymbol(look.index, common.rect.h),
      ...shape
    };
  // (a part with a picture keeps its symbol: the css hides it while the picture shows, and it is what is left when the
  // between-rows pass takes the picture away because it shows again within three screens)
  if (!look.picture) return { ...tile, tone: TILE_TONE };
  return { ...tile, tone: 'tonal-pic', art: { cardId: 'art:' + look.picture }, picKey: look.picture };
}

/**
 * The Art-pool pictures for `count` wordless parts (phone): the ones no card of the row shows first, then the rest,
 * each part a different one while the pool allows (a short pool starts over); none when the pool is empty. `start`
 * turns the deal from tide to tide.
 */
function pickTilePictures(args: { pool: string[]; avoid: string[]; count: number; start?: number }): string[] {
  const { pool, avoid, count, start = 0 } = args,
    order = [...pool.filter((path) => !avoid.includes(path)), ...pool.filter((path) => avoid.includes(path))];
  if (!order.length) return [];
  return Array.from({ length: count }, (_, part) => order[(start + part) % order.length]);
}

/** Which card each card part holds, by part. Desktop: a liked video goes to the part that holds the largest 16:9 box
 *  (home-tides-video.ts) and the other cards fill the rest in order. The phone and a tide with no video: the cards in
 *  order. null when a desktop video finds no part that holds one. */
function getHolds(cards: TideCard[], order: any[], setting: Setting): Map<any, Hold> | null {
  const { platform, mainH } = setting;
  if (platform === 'phone') {
    // (the text box part always holds a word-only card, the bright tone; the others by what they need, and a stand-in
    // Art picture that has no tall part to sit in is dropped: home-phone-motif-assign.ts)
    const seating = getMotifSeating(
      order.map((part) => ({ h: part.rect.h, isTextBox: part.name === TEXT_BOX })),
      cards.map((card) => ({
        hasOwnPicture: !!card.pic?.path && !(card.pic as { isArt?: boolean }).isArt,
        hasStandIn: !!(card.pic as { isArt?: boolean } | undefined)?.isArt,
        isTextBox: !!(card as { isQuote?: boolean }).isQuote || getTagLean((card as any).leanTags || []) === 'textbox'
      })),
      mainH
    );
    if (!seating) return null;
    const getDressed = (slot: number) =>
      (cards[slot].pic as { isArt?: boolean } | undefined)?.isArt && !seating.keepsArt[slot]
        ? { ...cards[slot], pic: undefined }
        : cards[slot];
    return new Map(
      order.flatMap((part, slot) =>
        seating.atPart[slot] >= 0
          ? [[part, { card: getDressed(seating.atPart[slot]), isThumb: !!getTideThumb(cards[seating.atPart[slot]]) }]]
          : []
      )
    );
  }
  if (!cards.some((card) => getTideThumb(card))) {
    // (no liked video: the card language seats them, art cards in tall parts first, words in the text box, media in a
    // part that is not wide: home-card-language.ts)
    const seats = order.map((part) => ({
        shape: getPartShape(part.rect),
        isTextBox: part.name === TEXT_BOX,
        w: typeof part.rect.w === 'number' ? part.rect.w : undefined
      })),
      facts = cards.map((card) => ({ kind: getCardKind(getKindFacts(card)), hasArt: !!getTideBackdrop(card) })),
      // (words that start far in from a straight side: a part set in so goes to a card whose words stand mid-card, else
      // it is left to its tile; no seating, and the Motif is not this tide's: home-tides-words-lined.ts)
      atPart = getLinedSeating(
        order.map((part) => ({ isSetIn: isSetInPart(part) })),
        cards.length,
        {
          seat: (kept) =>
            getSeating(
              kept.map((slot) => seats[slot]),
              facts
            ),
          isMid: (card) => facts[card].kind === 'words'
        }
      );
    if (!atPart) return null;
    return new Map(order.flatMap((part, slot) => (atPart[slot] >= 0 ? [[part, { card: cards[atPart[slot]] }]] : [])));
  }
  const slots = order.map((part) => ({
      part,
      top: part.rect.y, // (parts on one top sit side by side: their videos line up, home-tides-video.ts)
      safe: getPartSafe(part, true)
    })),
    placed = placeVideoCards(cards, slots);
  return placed && new Map([...placed].map(([slot, hold]) => [slot.part, hold]));
}

/** What the card language needs to know of a tide card. */
const getKindFacts = (card: TideCard) => ({
  type: (card as { type?: string }).type,
  leanTags: (card as { leanTags?: string[] }).leanTags,
  isQuote: (card as { isQuote?: boolean }).isQuote,
  text: card.text
});

/** Every card held to the language: a card in a part where it may not have a background picture draws as words on its
 *  tone (the picture is taken off; a liked video's thumbnail is not a background and stays). */
function getDressedHolds(holds: Map<any, Hold>, platform: Platform): Map<any, Hold> {
  return new Map(
    [...holds].map(([part, hold]) => {
      const path = getTideBackdrop(hold.card);
      if (!path) return [part, hold];
      const isStandIn = !!(hold.card.pic as { isArt?: boolean } | undefined)?.isArt,
        isAllowed = canWearArt({
          kind: getCardKind(getKindFacts(hold.card)),
          shape: getPartShape(part.rect, 0, platform),
          isStandIn,
          isTides: true
        });
      return [part, isAllowed ? hold : { ...hold, card: { ...hold.card, pic: undefined } }];
    })
  );
}

/** Phone: whether every part holds what it is given at the main height (home-phone-motif-rules.ts); the desktop has
 *  no such limit. */
function isHeld(parts: any[], holds: Map<any, Hold>, setting: Setting): boolean {
  const { platform, mainH } = setting;
  return (
    platform !== 'phone' ||
    canShapeHold(
      parts.map((part) => {
        const hold = holds.get(part),
          isMedia = !!hold?.isThumb;
        return {
          h: part.rect.h,
          hasPhoto: !!hold && (isMedia || !!getTideBackdrop(hold.card)),
          isTile: !hold,
          isCard: !!part.isCard,
          isTextBox: part.name === TEXT_BOX,
          headerW: part.safe ? part.safe.w : undefined,
          isMedia
        };
      }),
      mainH
    )
  );
}

/** The main height a phone row has: the one given, else the one the feed measured (B2); none on the desktop. */
const getMainH = (options: Pick<MotifOptions, 'platform' | 'mainH'>): number | undefined =>
  options.platform === 'phone' ? options.mainH || getKnownMainH() : undefined;

/** The board a row is laid out on at `total` px. A phone card is the main height, so its rows are not stretched for
 *  words: a stretch above 1 is no board. */
function getTideBoard(options: MotifOptions) {
  const { motif, platform, total } = options,
    mainH = getMainH(options),
    grow = options.grow ?? 1;
  if (!mainH) return getStretchedBoard(motif, platform, { width: total, grow });
  return grow > 1 ? null : getStretchedBoard(motif, platform, { width: total, grow: 1, mainH });
}

/** Phone: whether a curved card has no text box card beside it (a media card or a card on a picture in the text box
 *  part does not count), so the tide is drawn as plain boxes. */
function isMissingTextBoxCard(boardParts: any[], holds: Map<any, Hold>, platform: Platform): boolean {
  return (
    platform === 'phone' &&
    !hasTextBoxCard(
      boardParts.map((part: any) => {
        const hold = holds.get(part);
        return {
          rect: part.rect,
          isTextBox: part.name === TEXT_BOX,
          hasCard: !!hold,
          isMedia: !!hold?.isThumb,
          hasPicture: !!hold && !!getTideBackdrop(hold.card)
        };
      })
    )
  );
}

/** Phone: the text box card's words start where its partner card's words start (a new list of parts). */
function alignTextBoxSafe(parts: MotifTidePart[], boardParts: any[]): MotifTidePart[] {
  const boxIndex = parts.findIndex((part: any, index: number) => boardParts[index].name === TEXT_BOX && part.motif);
  if (boxIndex < 0) return parts;
  const aligned = getAlignedBoxSafe(
    parts.map((part: any, index: number) => ({
      rect: part.rect,
      safe: part.motif?.safe,
      isTextBox: index === boxIndex,
      hasCard: part.source.kind === 'card'
    }))
  );
  return aligned
    ? parts.map((part, index) =>
        index === boxIndex ? ({ ...part, motif: { ...part.motif, safe: aligned } } as any) : part
      )
    : parts;
}

/** Phone: whether the Motif cannot be drawn as one: no text box card beside the curved ones, or a normal card that
 *  is not the one main size (a part beside another), so the tide is drawn as plain boxes. */
function isUnfitPhoneShape(board: { parts: any[]; w: number }, holds: Map<any, Hold>, setting: Setting): boolean {
  if (setting.platform !== 'phone') return false;
  return (
    isMissingTextBoxCard(board.parts, holds, setting.platform) ||
    !isPlainSizeOk(getSizeFacts(board.parts), { width: board.w, mainH: setting.mainH })
  );
}

/** Each board part's rect and what it is, for the size check. */
const getSizeFacts = (boardParts: any[]) =>
  boardParts.map((part: any) => ({ rect: part.rect, isTextBox: part.name === TEXT_BOX, isCircle: !!part.isCircle }));

/** The phone's gap between cards (home-tides-rows.ts PHONE_CARD_GAP: one plain corner's width). */
const PHONE_GAP = PHONE_CORNER;
const CORNER_COUNT = 4;

/** Phone: a part that meets the text box keeps its curve only where it faces the text box (the text box part: where it
 *  faces a partner card or circle); its other corners are card corners and its other bites are dropped
 *  (home-phone-motif-curves.ts). A part with no outline from the board is left as it is. */
function makeFacingOnly(
  part: MotifTidePart,
  boardPart: any,
  facing: { partners: any[]; isBox: boolean }
): MotifTidePart {
  const motif = (part as any).motif;
  if (!motif || !boardPart.outline) return part;
  const curves = getFacingOutline({
    part: {
      outline: boardPart.outline,
      rect: boardPart.rect,
      holes: boardPart.holes,
      isMirrored: !!boardPart.isMirrored
    },
    partners: facing.partners,
    gap: PHONE_GAP,
    isKeepingHoles: facing.isBox
  });
  return { ...part, r: curves.r, motif: { ...motif, path: curves.path, holes: curves.holes } } as MotifTidePart;
}

/** Phone: a part that does not meet the text box part is a normal card: 28 px corners, no outline, no bites (a circle
 *  stays as it is). The text box part and the parts that meet it keep their curved outline. */
function makePlainBeyondTextBox(parts: MotifTidePart[], boardParts: any[], mainH?: number): MotifTidePart[] {
  const boxIndex = boardParts.findIndex((part: any) => part.name === TEXT_BOX);
  if (boxIndex < 0) return parts;
  const meets = getMeetsTextBox(
    boardParts.map((part: any) => part.rect),
    boxIndex,
    PHONE_GAP
  );
  const boxRect = boardParts[boxIndex].rect,
    partnerRects = boardParts
      .filter((other: any, index: number) => index !== boxIndex && (meets[index] || other.isCircle))
      .map((other: any) => other.rect);
  return parts.map((part, index) => {
    if (boardParts[index].isCircle) return part;
    if (meets[index])
      return makeFacingOnly(part, boardParts[index], {
        partners: index === boxIndex ? partnerRects : [boxRect],
        isBox: index === boxIndex
      });
    const plain: any = { ...part, r: Array(CORNER_COUNT).fill(PHONE_CORNER) };
    if (mainH) plain.rect = { ...part.rect, h: mainH }; // (a normal card is the one main height)
    delete plain.motif;
    delete plain.radius;
    return plain as MotifTidePart;
  });
}

/** The Art-pool picture each wordless part wears, by part: a wordless part wears a tonal picture of the Art pool, not a
 *  symbol, where the language says: the phone in any part that is not wide, the desktop in a tall one, within two Art
 *  pictures a tide; the rest keep their symbols. */
function getTilePictureMap(
  boardParts: any[],
  holds: Map<any, Hold>,
  args: { cards: TideCard[]; options: MotifOptions }
) {
  const { cards, options } = args;
  const { platform, tide } = options,
    tiles = boardParts.filter((part: any) => !holds.has(part)),
    wears = tiles.filter((part: any) => getTileArt(getPartShape(part.rect, 0, platform), platform)),
    artCards = [...holds.values()].filter((hold) => (hold.card.pic as { isArt?: boolean } | undefined)?.isArt).length,
    room = platform === 'phone' ? wears.length : Math.max(0, MAX_FULL_ART - artCards),
    pictures = pickTilePictures({
      pool: options.pool || [],
      avoid: cards.map((card) => getTideBackdrop(card)).filter(Boolean),
      count: Math.min(wears.length, room),
      start: tide
    });
  return new Map<any, string>(wears.slice(0, pictures.length).map((part: any, slot: number) => [part, pictures[slot]]));
}

/** One tide as its Motif at `total` px, or null when the Motif cannot hold the cards there. On the phone the Motif is
 *  laid out at the main height (`mainH`, else the one the feed measured: B2): its card parts are that tall, its board
 *  and this row's contentH are as tall as the rows come to, and rows cannot be stretched (`grow` above 1 is no fit). */
function getMotifRow(cards: TideCard[], options: MotifOptions): MotifRow | null {
  const { motif, platform, tide, padBottom } = options,
    setting = { platform, mainH: getMainH(options) },
    board = getTideBoard(options);
  if (!board) return null;
  if (platform === 'desktop') makeShownWidths(board.parts); // (the phone's cards never run under one another)
  const order = orderCardParts(board.parts);
  if (order.length < cards.length || order.length > cards.length + getSpareParts(motif)) return null;
  const seated = getHolds(cards, order, setting);
  if (!seated) return null; // (a liked video that no part can hold at this width)
  const holds = getDressedHolds(seated, platform);
  if (!isHeld(board.parts, holds, setting)) return null; // (phone: a card part not the main height, no room)
  if (isUnfitPhoneShape(board, holds, setting)) return null;
  const pictureOf = getTilePictureMap(board.parts, holds, { cards, options });
  const parts = board.parts.map((part: any, index: number) => {
    const common = {
        id: ID_PREFIX + (index + 1),
        group: 'motif:' + motif,
        rect: { ...part.rect },
        r: part.corners.slice()
      },
      hold = holds.get(part);
    return hold
      ? getCardPart(hold, part, common)
      : getTilePart(part, common, { index: tide + index, picture: pictureOf.get(part) });
  });
  const placed =
    platform === 'phone'
      ? alignTextBoxSafe(makePlainBeyondTextBox(parts, board.parts, setting.mainH), board.parts)
      : parts;
  // (a bright text box part has no bright partner: it takes the dark plain tone)
  getPartnerTones(placed, { bright: BRIGHT_TONE, plain: PLAIN_TONE, gap: PHONE_GAP }).forEach((tone, index) => {
    placed[index].tone = tone;
  });
  // (one lead: the first picture in the Motif is full colour, any other goes tonal; a liked video's inset
  // thumbnail is not a lead: user, 2026-11-15)
  let hasLead = false;
  for (const part of placed)
    if (part.tone === 'pic') {
      if (hasLead) part.tone = 'tonal-pic';
      hasLead = true;
    }
  return { key: `tide${tide}-motif`, parts: placed, contentH: board.h, padBottom, motif };
}

/** The Motif key a part belongs to ('' for none). */
const getPartMotif = (part: { group?: string }): string =>
  part.group && part.group.startsWith('motif:') ? part.group.slice('motif:'.length) : '';

if (typeof module !== 'undefined')
  module.exports = { ID_PREFIX, getMotifRow, getPartMotif, getTileSymbol, pickTilePictures };
