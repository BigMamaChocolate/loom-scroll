// caps: none
// Tapestry (view): Home: a liked video's media card in its Motif part on desktop (home-tides-video.ts has the
// geometry). placeVideoCard(slot, part, size) puts the slot's media card (home-media-card.ts drawMediaCard) in the
// part's safe area: its padding is the safe area (as a Motif card's words', art/look-motif-mask.ts getMotifPadding) and
// the 16:9 box has the width the part holds (css: home-tides.css, `tp-l2-video-card`). Run on every placement, so a
// resize takes the new box. applyRelay(part, fresh) copies a part's new place after a width change (false when the
// video no longer sits in the same part or no part box fits: the feed is drawn again), getRelayCards(parts, known)
// the cards of a Motif row as the layout needs them (the real cards, so a video is a video).
// Tested in Node: tapestry/test/home/home-tides-video-place.test.js.
const { getMotifPadding } = require('../art/look-motif-mask.ts');
const { setInlineSide, setInlinePadding } = require('./home-look-inline-sides.ts');
const { getCappedWidth, getIsWordsBeside, getSideBySideHeight, getSideBySideWidth } = require('./home-tides-video.ts');

type Size = { w: number; h: number };
type Box = { x: number; y: number; w: number; h: number; words: number };
type PlacedPart = { video?: Box; motif?: { safe?: Size & { x: number; y: number } } };
type RowPart = PlacedPart & { source: { kind: string; cardId?: string } };

const MEDIA_CARD = ':scope > .wh-ph-media';
const VIDEO_CLASS = 'wh-l2-video-card';
const SIDE_CLASS = 'wh-l2-video-side';
const NOTE_ITEMS = ':scope .wh-ph-notes > *';

/** The width of the video in a wide part, the words in a column right of it (narrower parts keep the stacked box,
 *  which has to beat the width it would have had with the crop held to a tenth); 0 for the stacked box, and always 0
 *  with no notes to put in the column (the picture then takes the whole width). */
function getBesideWidth(article: any, video: Box, safe: Size & { x: number; y: number }): number {
  const noteCount = article.querySelectorAll?.(NOTE_ITEMS).length ?? 0;
  if (!getIsWordsBeside(noteCount)) return 0;
  return getSideBySideWidth(safe, Math.max(video.y, safe.y), getCappedWidth(video));
}

/** The slot's media card takes the part's safe area as padding and the box's width; nothing for a part with no
 *  video. */
function placeVideoCard(slot: any, part: PlacedPart, size: Size): void {
  const article = part.video && part.motif ? slot.querySelector(MEDIA_CARD) : null;
  if (!article || !part.video) return;
  article.classList.add(VIDEO_CLASS);
  setInlinePadding(article, getMotifPadding(part.motif, size));
  // (a box lined up with its neighbours starts lower than its safe area: home-tides-video.ts lineUpVideos)
  const safeTop = part.motif?.safe?.y ?? 0;
  if (part.video.y > safeTop) setInlineSide(article, 'padding-top', part.video.y + 'px');
  const sideW = getBesideWidth(article, part.video, part.motif.safe as Size & { x: number; y: number });
  article.classList.toggle(SIDE_CLASS, sideW > 0);
  article.style.setProperty('--wh-l2-video-w', (sideW || part.video.w) + 'px');
  // (the stacked box is as wide as the safe area, its picture cropped to it; the side-by-side one is 16:9)
  article.style.setProperty('--wh-l2-video-h', (sideW ? getSideBySideHeight(sideW) : part.video.h) + 'px');
}

/** A part's new place after a width change; false when it held a video and the fresh layout puts the video elsewhere
 *  or holds none (the caller draws the feed again). */
function applyRelay(part: any, fresh: any): boolean {
  if (!!part.video !== !!fresh.video) return false;
  const { rect, r, motif, video } = fresh;
  Object.assign(part, { rect, r, ...(motif ? { motif: { ...motif, safe: motif.safe } } : {}) });
  if (video) Object.assign(part, { video });
  return true;
}

/** The cards of a Motif row's card parts, the known card (with its picture link and notes) where there is one. */
function getRelayCards(parts: RowPart[], known: Map<string, any>): { id: string }[] {
  return parts
    .filter((part) => part.source.kind === 'card')
    .map((part) => known.get(part.source.cardId as string) || { id: part.source.cardId as string });
}

if (typeof module !== 'undefined') module.exports = { applyRelay, getRelayCards, placeVideoCard };
