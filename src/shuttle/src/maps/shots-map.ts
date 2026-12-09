// caps: none
// Shuttle (view-model) mapper `shots` (channel feed; kind shot): the "New screenshot" card, one note at a time (the
// newest), no count. With no new share, the same card says "A few old screenshots" and shows the oldest backlog
// note. A dictated note (data.voice) says "Voice note" instead, new or old, with the same buttons.
// Title + the first two text lines; every line rides along (`lines`) for Trim lines. A thumbnail
// (`thumb`) only for a note that kept the picture, found by the picture helper (feed-pics-map.ts); it is not put in
// `pics`, so the picture does not also turn up as a card of its own.
// A review item in ctx.host.review (the plugin reads the inbox) makes the review card instead (shots-review-card.ts).
// With no review item and no screenshot card, ctx.host.review.life makes the sign-of-life line (shots-life-card.ts).
// Buttons: Keep, Trim lines, Park, Not needed, Open note (the first four are commands:
// apply-screenshot-card-action.ts).
// kit requires (dev/tools/to-modules.js)
const { loomWorkFeedPics } = require('./feed-pics-map.ts');
const { getReviewCard } = require('./shots-review-card.ts');
const { getLifeCard } = require('./shots-life-card.ts');

const SHOWN_LINES = 2;
const VOICE_TAG = 'Voice note';

const getMtimeOf = (finding: any): number => (finding.sources && finding.sources[0] && finding.sources[0].mtime) || 0;

/** @param {any} finding @param {any} host @returns {any} the picture of a picture note, else undefined */
function getThumb(finding: any, host: any) {
  if (finding.data.kept !== 'picture') return undefined;
  const holder: any = { id: finding.id, paths: [finding.subject] };
  loomWorkFeedPics.add([holder], [finding], host || {});
  return holder.pics ? holder.pics[0] : undefined;
}

const getNewestShare = (shots: any[]) =>
  shots.filter((shot) => !shot.data.backlog).sort((first, second) => getMtimeOf(second) - getMtimeOf(first))[0];
/** The card's tag word: a dictated note, else a new screenshot, else an old one. */
const getTagOf = (shot: any): string => {
  if (shot.data.voice) return VOICE_TAG;
  return shot.data.backlog ? 'A few old screenshots' : 'New screenshot';
};
/** Old screenshots are named by date, so the first name is the oldest. */
const getOldestBacklog = (shots: any[]) =>
  shots
    .filter((shot) => shot.data.backlog)
    .sort((first, second) => (first.subject < second.subject ? -1 : first.subject > second.subject ? 1 : 0))[0];

const loomMapShots = {
  id: 'shots',
  caps: [],
  host: 'personal',
  channel: 'feed',
  kinds: ['shot'],
  present(findings, ctx) {
    // the review card: a waiting inbox shot / voice note, else an untagged Scratch note (the host's `review`) takes the
    // seat of the finding-based card; one card at a time
    const review = ctx.host && ctx.host.review;
    if (review && review.item) return [getReviewCard(review, ctx)];
    const shots = findings.filter((finding) => finding.kind === 'shot');
    const newest = getNewestShare(shots) || getOldestBacklog(shots);
    // nothing waits (no review card, no screenshot card): the sign-of-life line takes the seat, never beside a card
    if (!newest)
      return review && review.life && (review.life.lastText || review.life.stuck.length)
        ? [getLifeCard(review.life, ctx)]
        : [];
    const { title, lines } = newest.data;
    const cardId = 'shot:' + newest.subject;
    const card: any = {
      id: cardId,
      key: cardId,
      type: 'shot',
      moment: 'other',
      shape: 'plain',
      size: 'narrow',
      tone: 'teal',
      source: 'Screenshots',
      tag: getTagOf(newest),
      title,
      text: lines.slice(0, SHOWN_LINES).join('\n'),
      lines,
      actions: [
        { id: 'shot-keep', label: 'Keep', style: 'solid' },
        { id: 'shot-trim', label: 'Trim lines', style: 'line' },
        { id: 'shot-park', label: 'Park', style: 'line' },
        { id: 'shot-letgo', label: 'Not needed', style: 'line' },
        { id: 'open', label: 'Open note', style: 'line', path: newest.subject }
      ],
      paths: [newest.subject],
      findings: [newest.id],
      stamp: ctx.now
    };
    const thumb = getThumb(newest, ctx.host);
    if (thumb) card.thumb = thumb;
    return [card];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapShots };
