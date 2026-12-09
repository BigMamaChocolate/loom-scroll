// caps: none
// Tapestry (view): Work Home, Look 2 in the phone layout (a phone, or a Home pane under 900 px): the board's rows as
// one column of cards, planned in order. Now sits first (a screenshot card is in the Look back row), then each row
// behind its label. Plain 28 px rectangles by default; Verbal and its partner make the horn; two interlocks never sit
// back to back (a row label between them is enough, otherwise the second turns plain). A circle pair is plain cards
// too: no pokeball on the phone (the user, 2026-11-07). The step and the arch window are shapes only
// (art/look-shapes.ts): no card uses them yet.
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-look-phone.test.js.
const { COVER_H, NO_LINES, PICTURE_H } = require('./home-look-narrow.ts');
const { isPhoneCardHidden } = require('./home-phone-empty-rules.ts');
const { getQuietRows } = require('./home-look-quiet-tiles.ts');
import type { Part, Row, RowMore } from '../types/look-pack';

const PHONE_CORNER = 28;
const PHONE_CORNERS = [PHONE_CORNER, PHONE_CORNER, PHONE_CORNER, PHONE_CORNER];
// (the Inspiration foot, and the bare pictures of the horn and the foot: a picture part has no card to give it a height
// on the phone, so it would only add a second 28 px gap to the column)
const LEFT_OUT = new Set(['foot', 'sync', 'circle']);

/** A part as the phone draws it: a plain 28 px rectangle, no cut, no bite, no frame. */
type PhonePart = Part & { rect: Part['rect'] };
type CardEntry = { kind: 'card' | 'now' | 'life'; part: PhonePart; h: number; canGrow: boolean };
type LabelEntry = { kind: 'label'; key: string; more?: RowMore; padBottom: number };
type HornEntry = { kind: 'horn'; upper: PhonePart; lower: PhonePart; isEmpty: boolean };
type PhoneEntry = CardEntry | LabelEntry | HornEntry;

const toPlain = (part: Part): PhonePart => ({
  ...part,
  r: PHONE_CORNERS,
  clip: undefined,
  bite: undefined,
  radius: undefined,
  archRadius: undefined,
  notchX: undefined,
  notchY: undefined,
  flatH: undefined,
  hasFrame: undefined,
  // (the board's placed twin figure is left out: it is drawn for the board's L, and the phone's clear-of-words rule
  // would hide it; the card gets the phone's default glyph instead, home-default-glyph.ts)
  symbol: NO_LINES.has(part.id) ? undefined : part.symbol
});

/** Whether a part is left out: tiles, empty partners outside an interlock and the small foot circle are not drawn. A
 *  held seat (`held`: the build's `quiet` roles, Personal's Todos seat) keeps its quiet tile, as on the desktop. */
const isLeftOut = (part: Part, held: string[] = []): boolean =>
  (part.source.kind === 'tile' && !held.includes(part.id)) || LEFT_OUT.has(part.id);

/** The height of a plain card: text grows to its words (no minimum), a picture or cover keeps a set height. */
function getPlainSize(part: Part): { h: number; canGrow: boolean } {
  if (part.source.kind === 'end') return { h: part.rect.h, canGrow: false };
  if (part.source.kind === 'cover' || part.source.kind === 'add-project') return { h: COVER_H, canGrow: false };
  const picture = PICTURE_H[part.id];
  return picture === undefined ? { h: 0, canGrow: true } : { h: picture, canGrow: false };
}

/** The sign-of-life line's part: the shot seat holding the card with the id `life` (shots-life-card.ts). */
const isLifePart = (part: Part): boolean => part.source.kind === 'card' && part.source.cardId === 'life';

const makeCard = (part: Part): CardEntry => ({ kind: 'card', part: toPlain(part), ...getPlainSize(part) });

/** The groups of a row, each its parts in order (a group's parts are side by side in the row's list). */
function getGroups(parts: Part[]): Part[][] {
  const groups: Part[][] = [];
  for (const part of parts) {
    const last = groups[groups.length - 1];
    if (last && part.group !== undefined && last[0].group === part.group) last.push(part);
    else groups.push([part]);
  }
  return groups;
}

const find = (parts: Part[], partId: string): Part | undefined => parts.find((part) => part.id === partId);

type Made = { entries: PhoneEntry[]; isNextUsed: boolean };

/** Verbal and its partner (the partner may be an empty card): the horn. */
function getHornEntry(verbal: Part, ask: Part): Made {
  const horn: HornEntry = {
    kind: 'horn',
    upper: toPlain(verbal),
    lower: toPlain(ask),
    isEmpty: ask.source.kind === 'empty'
  };
  return { entries: [horn], isNextUsed: false };
}

/** One group as entries: the horn, or plain cards (a circle pair included). */
function getGroupEntries(group: Part[], held: string[]): Made {
  const verbal = find(group, 'verbal'),
    ask = find(group, 'ask');
  if (group[0].group === 'n1' && verbal && ask) return getHornEntry(verbal, ask);
  return { entries: group.filter((part) => !isLeftOut(part, held)).map(makeCard), isNextUsed: false };
}

const isInterlock = (entry: PhoneEntry | undefined): boolean => !!entry && entry.kind === 'horn';

/** An interlock as plain cards, in reading order. */
const getPlainEntries = (entry: HornEntry): CardEntry[] =>
  [entry.upper, entry.lower].map((part) => ({ kind: 'card', part, ...getPlainSize(part) }));

/** A held seat the phone would hide (an empty card with no button, e.g. one that only shows a sample) is the desktop's
 *  quiet tile instead (getQuietRows), so the seat never just vanishes. Other parts are not touched. */
const getHeldTiles = (rows: Row[], hasAction: (label: string) => boolean, held: string[]): Row[] => {
  const isHidden = (part: Part): boolean => held.includes(part.id) && isPhoneCardHidden(part, hasAction);
  // (rows with no such seat are handed on as they are: nothing downstream sees a copy)
  return rows.map((row) =>
    row.parts.some(isHidden)
      ? {
          ...row,
          parts: row.parts.map((part) =>
            isHidden(part) ? getQuietRows([{ ...row, parts: [part] }], () => false)[0].parts[0] : part
          )
        }
      : row
  );
};

/** The board's rows as the phone's column. Now comes out of its row to sit first, with no label. */
function getLookPhone(
  rows: Row[],
  hasAction: (label: string) => boolean = () => false,
  held: string[] = []
): PhoneEntry[] {
  let now: Part | undefined;
  let life: Part | undefined;
  const entries: PhoneEntry[] = [];
  for (const row of getHeldTiles(rows, hasAction, held)) {
    const parts = row.parts.filter((part) => {
      // (an empty card with no button is not drawn on the phone; a horn then loses its partner and is one plain card,
      // and a row left with no card has no label: home-phone-empty-rules.ts)
      if (isPhoneCardHidden(part, hasAction)) return false;
      if (isLifePart(part) && !life) {
        life = part;
        return false;
      }
      if (part.id !== 'now' || now) return true;
      now = part;
      return false;
    });
    const groups = getGroups(parts),
      body: PhoneEntry[] = [];
    for (let index = 0; index < groups.length; index++) {
      const made = getGroupEntries(groups[index], held);
      if (made.isNextUsed) index++;
      body.push(...made.entries);
    }
    if (!body.length) continue;
    entries.push({ kind: 'label', key: row.key, more: row.more, padBottom: row.padBottom });
    for (const entry of body) {
      const before = entries[entries.length - 1];
      if (isInterlock(entry) && isInterlock(before)) entries.push(...getPlainEntries(entry as HornEntry));
      else entries.push(entry);
    }
  }
  const first: PhoneEntry[] = [];
  // (the sign-of-life line: first after the hero, as the approved mock)
  if (life) first.push({ ...makeCard(life), kind: 'life' });
  if (now) first.push({ kind: 'now', part: toPlain(now), ...getPlainSize(now) });
  return [...first, ...entries];
}

if (typeof module !== 'undefined') module.exports = { PHONE_CORNER, getLookPhone };
