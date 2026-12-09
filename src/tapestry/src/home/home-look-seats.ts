// caps: none
// Tapestry (view): Home, Look 2, desktop only: who sits in a seat that has no data (design laws 39 and 52, user OK
// 2026-11-10). An empty card first gives its seat to the row's next card with content: the first card of the row not
// on screen yet, in the row's own order, that may take the seat. A seat no card may take stays an empty card, with
// its header and "Nothing here today". The shape keeps all its seats; only who sits in one changes.
//   canTakeSeat(seat, card) -> whether the card may sit in the seat under the layout rules
//   getSeating(seats, cards, canSit?) -> { [role]: card } for the seats that got a card (the others stay empty)
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-look-seats.test.js.
import type { Rect, SlotCard } from '../types/look-pack';

type Seat = { role: string; rect: Rect; r?: number[] };
type CanSit = (seat: Seat, card: SlotCard) => boolean;
const HALVES = 2;

/** Whether every corner of the seat is half its short side or more: a circle (it keeps its size and
 *  its own kind, words do not fit it). */
function isCircle(seat: Seat): boolean {
  const radius = Math.min(seat.rect.w, seat.rect.h) / HALVES;
  return !!seat.r && seat.r.length > 0 && seat.r.every((corner) => corner >= radius);
}

/** Whether a card of the row may sit in a seat. A box of any shape takes it (the kind gives way to the shape, rule
 *  27, and the card language draws it); a circle takes no card. */
const canTakeSeat: CanSit = (seat) => !isCircle(seat);

/** The seats in the order given, each taking the first card left that may sit in it; a card sits once. */
function getSeating(seats: Seat[], cards: SlotCard[], canSit: CanSit = canTakeSeat): Record<string, SlotCard> {
  const left = cards.slice(),
    seating: Record<string, SlotCard> = {};
  for (const seat of seats) {
    const found = left.findIndex((card) => canSit(seat, card));
    if (found < 0) continue;
    seating[seat.role] = left[found];
    left.splice(found, 1);
  }
  return seating;
}

if (typeof module !== 'undefined') module.exports = { canTakeSeat, getSeating };
