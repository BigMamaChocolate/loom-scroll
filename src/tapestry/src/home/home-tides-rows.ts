// caps: none
// Tapestry (view): Home: the rows of the tides under today's end card (plan: cards-and-scroll.md, Part 2). Per tide of
// three resurfaced notes (channel `tide`, cards of type `forgotten`): an airy row (one card across), a heavy row (two
// side by side, packed with one 20 px gutter by home-look-pack.ts, in the split the matcher picks from TIDE_SPLITS,
// seeded from the cards and the width class: home-look-match.ts), then an end card with today's end geometry. Plain
// 28 px boxes; a card with a picture sits on it in full colour, a second picture in one band goes tonal (rule
// 63, C6); below 900 px and on the phone, one card to a line (the phone stacks the three).
// The Runner (design law 67): with a `date`, the Pattern (home-tides-pattern.ts) deals each tide a Motif of the
// approved catalog, and a tide whose Motif holds its cards at this width is drawn as that Motif, one row
// (home-tides-motif.ts); on the board a Motif that cannot hold them (or a liked video, which sits inset in the part
// that holds the largest 16:9 box: home-tides-video.ts) hands the tide to the Pattern's next Motif; a tide no Motif
// holds stays the plain rows above. Desktop narrow (below 900 px) stays plain
// (below 900 px the layout is plain boxes); the phone deals its own boards to every other tide, at `total` = the card
// width. getTideRows(cards, { total, layout: 'look'|'narrow'|'phone', asked, end, date }) -> { rows }: `asked` is how
// many tides were asked for, `end` today's end part (its rect is copied). Each end card's source says its tide,
// whether it is the last and whether the vault has no note left to show (fewer cards came back
// than asked; the mapper deals the notes again, so that only happens when there is no note at all).
// getTideEnd(count, asked) -> { canGo, isDone } for the last end card. Each part carries its `line` and `picKey` for
// the
// between-rows pass. Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tides-rows.test.js.
const { pack } = require('./home-look-pack.ts');
const { LOOK_GUTTER } = require('../art/look-tokens.ts');
const { TIDE_SIZE, TIDE_SPLITS } = require('./home-tides-constants.ts');
const { matchLayout } = require('./home-look-match.ts');
const { getMatchFaults } = require('./home-look-rule-table.ts');
const { SCREEN_H, SCREENS_APART, getMotifCandidates, getMotifDeals } = require('./home-tides-pattern.ts');
const { makeRecentMotifs, sortFreshFirst } = require('./home-tides-recent.ts');
const { getMotifRow } = require('./home-tides-motif.ts');
const { isEndedByFullWidthCard, isFirstCardIndented } = require('./home-tides-words-lined.ts');
const { getMediaPartH } = require('./home-media-size.ts');
const { getKnownMainH } = require('./home-phone-main-card-rules.ts');
const { getTideBackdrop, getTideThumb, getVideoOffAiry } = require('./home-tides-thumb.ts');
const { canWearArt, getCardKind, getPartShape } = require('./home-card-language.ts');
import type { Part, Row } from '../types/look-pack';

type TideCard = {
  id: string;
  text?: string;
  title?: string;
  notes?: unknown[];
  pic?: { path: string; ratio?: number; href?: string };
};
type Layout = 'look' | 'narrow' | 'phone';
type TideOptions = {
  total: number;
  layout: Layout;
  asked: number;
  end?: Part;
  date?: string;
  grow?: Map<number, number>;
  pool?: string[]; // (the Art pool: the phone's wordless Motif parts wear its pictures)
};
type TidePart = Omit<Part, 'rect'> & {
  rect: { x: number; y: number; w: number | 'full'; h: number };
  line?: string;
  picKey?: string;
  canGrow?: boolean;
  isMedia?: boolean; // (the phone's media card: the picture inside the card, on top; D9)
};
type TideRow = Omit<Row, 'parts'> & { parts: TidePart[]; match?: string }; // match: the split the matcher picked

const CORNERS = [TIDE_SIZE.corner, TIDE_SIZE.corner, TIDE_SIZE.corner, TIDE_SIZE.corner];
const PLAIN_TONE = 's2'; // (the recipes' plain box tone)
const HALVES = 2; // (the end bar is centred)
const PART_IDS = ['tide-a', 'tide-b', 'tide-c'];

/** How many tides the cards fill, and whether a next tide can still be asked for (canGo). A reopen keeps the host's
 *  count, so the asked count is at least what the cards fill. */
function getTideEnd(count: number, asked: number): { canGo: boolean; isDone: boolean } {
  const want = Math.max(asked, Math.ceil(count / TIDE_SIZE.cards));
  const isDone = want > 0 && count < want * TIDE_SIZE.cards;
  return { canGo: !isDone, isDone };
}

/** One card as a plain box: its picture behind it (full colour) or the plain tone. */
function getTidePart(
  card: TideCard,
  partId: string,
  place: { rect: TidePart['rect']; total?: number; isPhone?: boolean }
): TidePart {
  const { rect, total = 0 } = place;
  // (a liked video's picture is in its card, not the background; and the card language: no background picture in a
  // wide part, no stand-in on words or media: home-card-language.ts)
  const backdrop = getTideBackdrop(card),
    path =
      backdrop &&
      canWearArt({
        kind: getCardKind({
          type: (card as { type?: string }).type,
          leanTags: (card as { leanTags?: string[] }).leanTags,
          isQuote: (card as { isQuote?: boolean }).isQuote,
          text: card.text
        }),
        shape: getPartShape(rect, total, place.isPhone ? 'phone' : 'desktop'),
        isStandIn: !!(card.pic as { isArt?: boolean } | undefined)?.isArt,
        isTides: true
      })
        ? backdrop
        : undefined;
  return {
    id: partId,
    source: { kind: 'card', cardId: card.id },
    tone: path ? 'pic' : PLAIN_TONE,
    r: CORNERS,
    rect,
    line: card.text,
    picKey: path,
    art: path ? { cardId: 'art:' + path } : undefined,
    // (a liked video: the phone's media card, home-media-card.ts. A media card always shows its media (user,
    // 2026-11-23): a plain desktop row has no room for the 16:9 picture, so its liked video is a plain card there)
    ...(getTideThumb(card) && place.isPhone ? { isMedia: true } : {})
  };
}

/** A phone card with a picture as ONE media card: the picture sits in the card, not behind it (D9). Its height is
 *  the picture at its own ratio plus the words, so it varies from card to card; it grows to what it holds. */
function getMediaPart(card: TideCard, partId: string, total: number): TidePart {
  const height = getMediaPartH(total, {
    ratio: card.pic?.ratio,
    hasTitle: !!card.title,
    noteCount: (card.notes || []).length
  });
  return {
    id: partId,
    source: { kind: 'card', cardId: card.id },
    tone: PLAIN_TONE,
    r: CORNERS,
    rect: { x: 0, y: 0, w: 'full', h: height },
    line: card.text,
    picKey: card.pic?.path,
    canGrow: true,
    isMedia: true
  };
}

/** The gap between two cards on the phone (numbers.md: 28 px). */
const PHONE_CARD_GAP = 28;

/** The room a phone row takes: its cards at the one main height (B2), a gap between. A sleeping row is this tall. */
const getPhoneRowH = (cardCount: number, mainH: number): number => cardCount * mainH + (cardCount - 1) * PHONE_CARD_GAP;

/** A row of one or two cards: side by side on the board, one to a line in a column. */
function getCardRow(cards: TideCard[], ids: string[], options: TideOptions & { key: string; h: number }): TideRow {
  const { total, layout, key, h } = options;
  let parts: TidePart[];
  let match: string | undefined;
  if (layout === 'look') {
    // (a heavy row of two: the matcher picks its split, seeded from the cards and the width class; one card is across)
    const splits = cards.length > 1 ? TIDE_SPLITS : [{ id: 'across', natW: [1] }];
    const chosen = matchLayout(
      splits.map((split: { id: string; natW: number[] }) => ({
        id: split.id,
        kind: 'seeded',
        get: () => getSplitParts(cards, ids, { total, h, natW: split.natW })
      })),
      { ids: cards.map((card) => card.id), total, isPass: (tried: Part[]) => !getMatchFaults(tried, total).length }
    );
    parts = chosen.parts as TidePart[];
    if (cards.length > 1) match = chosen.id;
  } else {
    parts = cards.map((card, index) => {
      // (an Art folder picture is the card's background on the phone too: its words stay; user, 2026-11-08)
      if (layout === 'phone' && card.pic?.path && !(card.pic as { isArt?: boolean }).isArt)
        return getMediaPart(card, ids[index], total);
      const part = getTidePart(card, ids[index], {
        rect: { x: 0, y: index * (h + LOOK_GUTTER), w: 'full', h },
        total,
        isPhone: layout === 'phone'
      });
      return { ...part, canGrow: !part.picKey };
    });
  }
  // (one lead per band: a second picture beside the first goes tonal)
  if (layout === 'look' && parts.filter((part) => part.tone === 'pic').length > 1) {
    const last = parts.length - 1;
    parts[last] = { ...parts[last], tone: 'tonal-pic' };
  }
  // (a column: the parts' own heights, which differ when a media card holds its picture at the picture's ratio. The
  // phone's cards are all the one main height, so its row is that many cards and gaps, and nothing under it: a sleeping
  // row holds the room its cards will take, not a board's)
  const isPhone = layout === 'phone';
  const contentH = isPhone
    ? getPhoneRowH(parts.length, h)
    : layout === 'look'
      ? h
      : parts.reduce((sum, part) => sum + part.rect.h, 0) + (parts.length - 1) * LOOK_GUTTER;
  return { key, parts, contentH, padBottom: isPhone ? 0 : TIDE_SIZE.padBottom, ...(match ? { match } : {}) };
}

/** The cards side by side, their widths in the split's proportions, packed with one gutter across the row. */
type Split = { total: number; h: number; natW: number[] };
function getSplitParts(cards: TideCard[], ids: string[], split: Split): TidePart[] {
  const slots = pack(
    cards.map((_, index) => ({ id: ids[index], natW: split.natW[index] })),
    split.total
  );
  return cards.map((card, index) =>
    getTidePart(card, ids[index], {
      rect: { x: slots[ids[index]].x, y: 0, w: slots[ids[index]].w, h: split.h },
      total: split.total
    })
  );
}

/** The end card of tide `tide`: today's end geometry, its tide, whether it is the last and whether all is shown. */
function getEndRow(tide: number, options: TideOptions, state: { isLast: boolean; isDone: boolean }): TideRow {
  const { end, total } = options,
    width = Math.min(TIDE_SIZE.endW, total),
    // (today's end part may be shorter than the button and its 20 px margins need: the end card takes the taller)
    rect = end
      ? { ...end.rect, h: Math.max(end.rect.h, TIDE_SIZE.endH) }
      : { x: Math.round((total - width) / HALVES), y: 0, w: width, h: TIDE_SIZE.endH };
  if (options.layout !== 'look') Object.assign(rect, { x: 0, y: 0, w: 'full' });
  const part: TidePart = {
    id: 'end',
    source: { kind: 'end', tide, isLast: state.isLast, isDone: state.isDone },
    tone: end?.tone ?? PLAIN_TONE,
    r: end?.r,
    rect
  };
  return { key: `tide${tide}-end`, parts: [part], contentH: rect.h, padBottom: TIDE_SIZE.padBottom };
}

/** Every tide's rows, in order. */
/** The Motif each tide is dealt (null for none): only with a date, on the board and on the phone. */
function getDeals(count: number, cardCount: number, options: TideOptions): (string | null)[] {
  const { layout, date } = options;
  if (!date || layout === 'narrow') return new Array(count).fill(null);
  const counts = Array.from({ length: count }, (_, tideAt) =>
    Math.min(TIDE_SIZE.cards, cardCount - tideAt * TIDE_SIZE.cards)
  );
  return getMotifDeals(counts, { date, platform: layout === 'phone' ? 'phone' : 'desktop' });
}

/** A tide as its dealt Motif, or null (no deal, no fit, or a phone tide whose words did not fit: grow 0 is plain
 *  boxes; any other number stretches the rows). */
/** Whether a Motif row would sit under a full-width margin card with its own first words far in (layout look only):
 *  their words could not line up, so the next Motif is tried (home-tides-words-lined.ts). */
function isUnderMargin(row: TideRow, options: TideOptions & { above?: TideRow }): boolean {
  return (
    options.layout === 'look' &&
    !!options.above &&
    isEndedByFullWidthCard(options.above, options.total) &&
    isFirstCardIndented(row)
  );
}

function getShaped(
  batch: TideCard[],
  motif: string | null,
  options: TideOptions & { tide: number; avoid: string[]; above?: TideRow }
) {
  const grow = options.grow?.get(options.tide);
  if (!motif || grow === 0) return null;
  const platform = options.layout === 'phone' ? 'phone' : 'desktop',
    // (desktop: a Motif that cannot hold the cards here, or a liked video (home-tides-video.ts), hands the tide to the
    // Pattern's next Motif, the ones shown within three screens last; none holds them and the tide is plain boxes,
    // plain boxes. The phone does the same: its dealt Motif first, then the other Motifs that fit the cards, because
    // most of them hold only one photo card in the one tall part and a single Motif would almost never be drawn.)
    candidates = sortFreshFirst(
      getMotifCandidates(batch.length, {
        date: options.date as string,
        platform,
        tide: options.tide,
        first: motif
      }),
      options.avoid
    ),
    // (the phone never repeats a Motif shown within three screens: its dealt one and the other fresh ones)
    tries = platform === 'phone' ? candidates.filter((key) => !options.avoid.includes(key)) : candidates;
  for (const key of tries) {
    const row = getMotifRow(batch, {
      motif: key,
      platform,
      total: options.total,
      tide: options.tide,
      padBottom: TIDE_SIZE.padBottom,
      grow,
      pool: options.pool
    });
    if (row && !isUnderMargin(row, options)) return row;
  }
  return null;
}

function getTideRows(cards: TideCard[], options: TideOptions): { rows: TideRow[] } {
  const { isDone } = getTideEnd(cards.length, options.asked),
    count = Math.ceil(cards.length / TIDE_SIZE.cards),
    isColumn = options.layout !== 'look',
    // (the phone's card is the one main height)
    columnH = options.layout === 'phone' ? getKnownMainH() : TIDE_SIZE.columnH,
    deals = getDeals(count, cards.length, options),
    recent = makeRecentMotifs(SCREENS_APART * SCREEN_H.desktop),
    rows: TideRow[] = [];
  let top = 0; // (px from the first tide's top: where the next tide starts)
  for (let tideAt = 0; tideAt < count; tideAt++) {
    const tide = tideAt + 1,
      batch = cards.slice(tideAt * TIDE_SIZE.cards, tide * TIDE_SIZE.cards),
      [first, ...rest] = options.layout === 'look' ? getVideoOffAiry(batch) : batch,
      shaped = getShaped(batch, deals[tideAt], {
        ...options,
        tide,
        avoid: recent.getAvoid(top),
        above: rows[rows.length - 1]
      }),
      rowsBefore = rows.length;
    if (shaped) rows.push(shaped as TideRow);
    else
      rows.push(
        getCardRow([first], PART_IDS, {
          ...options,
          key: `tide${tide}-airy`,
          h: isColumn ? columnH : TIDE_SIZE.airyH
        })
      );
    if (rest.length && !shaped)
      rows.push(
        getCardRow(rest, PART_IDS.slice(1), {
          ...options,
          key: `tide${tide}-heavy`,
          h: isColumn ? columnH : TIDE_SIZE.heavyH
        })
      );
    if (shaped) recent.note(shaped.motif, top + shaped.contentH);
    top += rows.slice(rowsBefore).reduce((sum, row) => sum + row.contentH + row.padBottom, 0);
    // (no end card between tides: the scroll loads the next tide by itself; only the very end, once no note is left
    // to show, gets one. User, 2026-11-07: "once I click more, that's it, proceed with infinite scroll")
    if (tide === count && isDone) rows.push(getEndRow(tide, options, { isLast: true, isDone: true }));
  }
  return { rows };
}

if (typeof module !== 'undefined') module.exports = { getTideEnd, getTideRows };
