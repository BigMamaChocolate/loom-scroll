// caps: none
// Shuttle (view-model) rule: media on the phone's scroll (D9). A phone scroll draws a Motif in every odd tide and plain
// tides in the even ones; a note with a picture is one media card, and the media cards belong in the plain (even)
// tides, so the styled tides around them stay text (design law: one full-colour card to a screen).
//   getMediaDeal(items, { isPhone, kept, isMedia }) -> the same items, picture ones moved into the even tides' slots
//   getPictureInEveryTide(items, { kept, isMedia }) -> the same items, a picture moved into each tide that has none
//   getPictureInEveryTideWithin(items, options, upTo) -> { items, isStarved }: the same for the tides before upTo only,
//     and whether a tide found no picture while the rest of the deal could still hold one (deal further, run again)
//   getMediaDateLine(fields) ->"Taken 14 June 2024" / "Liked 14 June 2024", '' when the note has no date
// The deal is greedy and in order: an even slot takes the next picture item (else the next text one), an odd slot the
// next text item (else the next picture one), so nothing is lost and a vault with no pictures keeps its order. The
// first `kept` items (the tides already drawn today) stay where they are. Desktop: unchanged.
// Pure: no Obsidian, no DOM. Tested in Node: shuttle/test/maps/media-deal.test.js.

const TIDE_CARDS = 3;
const TIDE_PAIR = 2; // (the styled and the plain tide alternate)
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];
const DAY = /^(\d{4})-(\d{2})-(\d{2})/;

type TideOptions<T> = { kept?: number; isMedia?: (item: T) => boolean };
type DealOptions<T> = TideOptions<T> & { isPhone: boolean };

/** Whether slot `index` (0-based, over the whole scroll) is in an even (plain) tide. */
const getIsPlainTide = (index: number): boolean => Math.floor(index / TIDE_CARDS) % TIDE_PAIR === 1;

function getMediaDeal<T extends { pic?: unknown }>(items: T[], options: DealOptions<T>): T[] {
  const { isPhone, isMedia = (item: T) => !!item.pic } = options;
  const kept = Math.max(0, Math.min(items.length, options.kept || 0));
  if (!isPhone) return items.slice();
  const tail = items.slice(kept);
  const pictures = tail.filter(isMedia);
  if (!pictures.length) return items.slice();
  const text = tail.filter((item) => !isMedia(item));
  const dealt = tail.map((_item, position) => {
    const first = getIsPlainTide(kept + position) ? pictures : text;
    const second = first === pictures ? text : pictures;
    return (first.length ? first : second).shift() as T;
  });
  return items.slice(0, kept).concat(dealt);
}

type PictureOptions<T> = TideOptions<T> & { canPull?: (tideFirst: T, item: T) => boolean };

/** Every tide gets a picture (the user, 2026-11-08; desktop and phone): a tide with none takes the next picture item
 *  after it as its second card, the rest moving down one. The first `kept` items stay; `canPull(tideFirst, item)`
 *  limits where a picture may come from (the scroll: the same round, so no note shows twice in one round and a drawn
 *  tide keeps its cards). Once no picture is left the order is as it came.
 *  `upTo` (an item count; default every tide) limits the pass to the tides starting before it. `isStarved` is true when
 *  such a tide found no picture in `items` while a later item (items past the end, in the same order) could still
 *  pass canPull for it: then the result may differ if `items` is dealt further, and the caller deals more. */
function getPictureInEveryTideWithin<T extends { pic?: unknown }>(
  items: T[],
  options: PictureOptions<T>,
  upTo: number = Infinity
): { items: T[]; isStarved: boolean } {
  const { isMedia = (item: T) => !!item.pic, kept = 0, canPull = () => true } = options,
    out = items.slice();
  const first = Math.ceil(Math.max(0, kept) / TIDE_CARDS) * TIDE_CARDS;
  let isStarved = false;
  for (let start = first; start < out.length && start < upTo; start += TIDE_CARDS) {
    if (out.slice(start, start + TIDE_CARDS).some(isMedia)) continue;
    const next = out.findIndex(
      (item, index) => index >= start + TIDE_CARDS && isMedia(item) && canPull(out[start], item)
    );
    if (next < 0) {
      if (canPull(out[start], out[out.length - 1])) isStarved = true;
      continue;
    }
    const [picture] = out.splice(next, 1);
    out.splice(Math.min(start + 1, out.length), 0, picture);
  }
  return { items: out, isStarved };
}

function getPictureInEveryTide<T extends { pic?: unknown }>(items: T[], options: PictureOptions<T>): T[] {
  return getPictureInEveryTideWithin(items, options).items;
}

/** @returns "Taken 14 June 2024" (a taken stamp or day), "Liked 14 June 2024", or '' */
function getMediaDateLine(fields: { taken?: string; liked?: string }): string {
  const source = fields.taken ? { word: 'Taken', text: fields.taken } : { word: 'Liked', text: fields.liked || '' };
  const match = DAY.exec(source.text);
  if (!match || Number(match[2]) < 1 || Number(match[2]) > MONTHS.length) return '';
  return `${source.word} ${Number(match[3])} ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

if (typeof module !== 'undefined')
  module.exports = { getMediaDeal, getMediaDateLine, getPictureInEveryTide, getPictureInEveryTideWithin };
