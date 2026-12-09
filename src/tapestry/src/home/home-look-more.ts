// caps: none
/* eslint-disable no-magic-numbers --
   the heights of the lines of a "See all" row are Look 2's own, set beside the board's card heights. */
// Tapestry (view): Work Home, Look 2: "See all". A row has room for its slots; the cards (and project covers) it has no
// slot for stay reachable behind a quiet "See all N" link in the row's header, and when it is opened they sit in a
// recipe row drawn for how many there are: lines of up to three, a short last line shares the row (never a hole).
// Replaces the plain three-across grid of addExtras. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/home/home-look-more.test.js.
const { LOOK_GUTTER, LOOK_CORNERS, COVER_CORNERS } = require('../art/look-tokens.ts');
const { getBottomOf, pack } = require('./home-look-pack.ts');
const { COVER_SYMBOLS } = require('./home-look-slots-mid.ts');
import type { Part, Row, Sorted, Source } from '../types/look-pack';

const PER_LINE = 3;
const CARD_H = 240;
const LONE_CARD_H = 260;
const COVER_H = 340;

/** The cards in each line of a "See all" row: threes, then what is left; four is two and two, so no line ends alone. */
function getMoreLines(count: number): number[] {
  const lines: number[] = [];
  for (let left = count; left > 0;) {
    const take = left === PER_LINE + 1 ? 2 : Math.min(PER_LINE, left);
    lines.push(take);
    left -= take;
  }
  return lines;
}

/** The parts of the "See all" row for these sources at the row's width: y from 0, edge to edge on every line. */
function getMoreParts(sources: Source[], total: number): { parts: Part[]; contentH: number } {
  const parts: Part[] = [];
  let first = 0,
    top = 0;
  for (const size of getMoreLines(sources.length)) {
    const line = sources.slice(first, first + size),
      slots = pack(
        line.map((source, index) => ({ id: String(index), natW: 1 })),
        total
      ),
      isCover = line.some((source) => source.kind === 'cover'),
      height = isCover ? COVER_H : size === 1 ? LONE_CARD_H : CARD_H;
    line.forEach((source, index) => {
      const slot = slots[String(index)];
      parts.push({
        id: 'more' + (first + index),
        source,
        rect: { x: slot.x, y: top, w: slot.w, h: height },
        tone: source.kind === 'cover' ? 'tonal' : 's2',
        r: source.kind === 'cover' ? COVER_CORNERS : LOOK_CORNERS,
        ...(source.kind === 'cover' ? { symbol: COVER_SYMBOLS[source.index % COVER_SYMBOLS.length] } : {})
      });
    });
    first += size;
    top += height + LOOK_GUTTER;
  }
  return { parts, contentH: getBottomOf(parts) };
}

type MoreContext = {
  sort: Pick<Sorted, 'cards' | 'used'>;
  total: number;
  /** card type to row key (a type with no row goes to Needs you) */
  rowOf: Record<string, string>;
  /** the rows whose "See all" is open */
  open: string[];
  /** more sources for a row, besides the cards (the covers past the board's line) */
  extra?: Record<string, Source[]>;
};

const isOwn = (part: Part): boolean => part.source.kind === 'card' || part.source.kind === 'cover';

/** Finds the row for a key, else Needs you, else Headlines; with none of them, makes Needs you. */
function getRowFor(rows: Row[], key: string): Row {
  let row = rows.find((item) => item.key === key) || rows.find((item) => item.key === 'needs');
  row = row || rows.find((item) => item.key === 'headlines');
  if (!row) {
    row = { key: 'needs', parts: [], contentH: 0, padBottom: 40 };
    rows.push(row);
  }
  return row;
}

/**
 * The rows with every card that has no slot kept: each row says how many (`more`) and, when opened (or when it has
 * nothing else to show), holds them in a recipe row below its own parts.
 */
function addMore(rows: Row[], context: MoreContext): Row[] {
  const { sort, rowOf, open, extra = {} } = context,
    out = rows.slice(),
    pending = new Map<string, Source[]>();
  for (const [key, sources] of Object.entries(extra)) if (sources.length) pending.set(key, sources.slice());
  for (const card of sort.cards) {
    if (sort.used.has(card.id)) continue;
    const row = getRowFor(out, rowOf[String(card.type)] ?? 'needs');
    pending.set(row.key, [...(pending.get(row.key) ?? []), { kind: 'card', cardId: card.id }]);
    sort.used.add(card.id);
  }
  for (const [key, sources] of pending) {
    const row = getRowFor(out, key),
      ownCount = row.parts.filter(isOwn).length,
      hasLink = row.parts.length > 0,
      isOpen = open.includes(row.key) || !hasLink;
    row.more = { count: sources.length, total: ownCount + sources.length, open: isOpen, hasLink };
    if (!isOpen) continue;
    const more = getMoreParts(sources, context.total),
      top = row.parts.length ? getBottomOf(row.parts) + LOOK_GUTTER : 0;
    row.parts = [
      ...row.parts,
      ...more.parts.map((part) => ({ ...part, rect: { ...part.rect, y: part.rect.y + top } }))
    ];
    row.contentH = getBottomOf(row.parts);
  }
  return out;
}

if (typeof module !== 'undefined') module.exports = { addMore, getMoreLines, getMoreParts };
