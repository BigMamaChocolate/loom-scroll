// caps: none
// Tapestry (view): Home: liked videos in the scroll (the tides). A liked video's picture sits inside its card, never
// the card's background (user, 2026-11-08): on desktop the card is the phone's media card (home-media-card.ts), in the
// taller two-up row; any other picture stays the background.
// getTideBackdrop(card) -> the picture path the card sits on, '' for none (a liked video, or no picture)
// getTideThumb(card) -> { path, href } of a liked video's thumbnail, null for any other card
// getVideoOffAiry(batch) -> the tide's cards, a liked video moved out of the one-across spot
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tides-thumb.test.js.

type ThumbCard = { pic?: { path?: string; href?: string } };

/** The picture the card sits on: its own, except a liked video's (that one is a thumbnail). */
function getTideBackdrop(card: ThumbCard): string {
  const pic = card.pic;
  return pic && pic.path && !pic.href ? pic.path : '';
}

/** A liked video's thumbnail and the link it opens; null when the card is no liked video. */
function getTideThumb(card: ThumbCard): { path: string; href: string } | null {
  const pic = card.pic;
  return pic && pic.path && pic.href ? { path: pic.path, href: pic.href } : null;
}

/** A tide's cards with a liked video moved out of the first (one-across) spot: it trades places with the first card
 *  that is no video, so the video lands in the taller two-up row. A tide with no such card keeps its order. */
function getVideoOffAiry<T extends ThumbCard>(batch: T[]): T[] {
  if (!batch.length || !getTideThumb(batch[0])) return batch;
  const swap = batch.findIndex((card) => !getTideThumb(card));
  if (swap < 0) return batch;
  const out = batch.slice();
  [out[0], out[swap]] = [out[swap], out[0]];
  return out;
}

if (typeof module !== 'undefined') module.exports = { getTideBackdrop, getTideThumb, getVideoOffAiry };
