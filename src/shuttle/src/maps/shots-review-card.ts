// caps: none
// Shuttle (view-model): the REVIEW version of the "New screenshot" card (shots-map.ts hands it the host's review
// item). ctx.host.review = { item, guess?, lastKind? } (item from bolts review-card: an inbox screenshot or voice
// note, or an untagged Scratch note; guess = { kind, topics } once the model has answered; lastKind = the last kind the
// user used). The same card spec as the finding-based one: label, title, thumbnail, two lines, the guess as ONE body
// line (no chips, no counts). One row: File it (solid), Not now (line); the "..." list is `menu` (the card contract
// allows five actions). Nothing here writes: the view runs the buttons (home-review-card.ts) through the plugin.
// getReviewCard(review, ctx) -> a card
// Tested in Node (test/maps/shots-review-card.test.js).
const { getTimeLabel, getGuessLine, REVIEW_KINDS } = require('../../../bolts/src/review-card/review-card.ts');
const { INTAKE_BY_KIND } = require('../../../bolts/src/intake-types/intake-types.ts');

const SHOWN_LINES = 2;
const SCRATCH_TAG = 'Scratch note';
const OLD_WORD = 'A few old screenshots';

const getAct = (actId: string, label: string, extra: { style?: string; path?: string } = {}) => ({
  id: actId,
  label,
  style: 'line',
  ...extra
});

/** The "..." list of an inbox shot or voice note: every function of the old review window, in the approved order. */
const getShotMenu = (item: any) => [
  getAct('review-kind', 'Change kind'),
  getAct('review-topics', 'Change topics'),
  getAct('review-trim', 'Trim lines'),
  getAct('review-park', 'Park'),
  getAct('review-letgo', 'Not needed'),
  getAct('open', 'Open note', { path: item.path }),
  getAct('review-pause', 'Pause')
];

const getScratchMenu = (item: any) => [
  getAct('review-topics', 'Change topics'),
  getAct('open', 'Open note', { path: item.path }),
  getAct('review-pause', 'Pause'),
  getAct('review-never', "Don't ask again")
];

/** The card tag word of an intake kind (the screenshot's for any kind without its own). */
const getCardWord = (type: string): string => (INTAKE_BY_KIND[type] || {}).cardWord || INTAKE_BY_KIND.shot.cardWord;

function getTagOf(item: any): string {
  if (item.source === 'scratch') return SCRATCH_TAG;
  if (item.isBacklog) return OLD_WORD;
  return `${getCardWord(item.type)} · ${getTimeLabel(item.taken)}`;
}

/** The picture of a screenshot: its vault path, or (an outside inbox) the path the view reads itself. */
function getThumbFields(item: any): Record<string, unknown> {
  if (!item.picture) return {};
  if (item.isOutside) return { thumbOutside: item.picture };
  return { thumb: { path: item.picture, note: item.path } };
}

function getReviewCard(review: any, ctx: any) {
  const { item } = review;
  const guess = review.guess || { kind: '', topics: [] };
  const isScratch = item.source === 'scratch';
  return {
    id: item.id,
    key: item.id,
    type: 'shot',
    review: true,
    reviewSource: item.source,
    moment: 'other',
    shape: 'plain',
    size: 'narrow',
    tone: 'teal',
    source: isScratch ? 'Scratch' : 'Screenshots',
    tag: getTagOf(item),
    title: item.title,
    text: item.lines.slice(item.skip || 0, (item.skip || 0) + SHOWN_LINES).join('\n'),
    lines: item.lines,
    guessLine: getGuessLine({ source: item.source, ...guess, lastKind: review.lastKind, choice: review.choice }),
    reviewSkip: item.skip || 0,
    reviewGuess: { kind: guess.kind || '', topics: guess.topics || [] },
    reviewKinds: REVIEW_KINDS,
    actions: [
      getAct('review-file', isScratch ? 'Add topic' : 'File it', { style: 'solid' }),
      getAct('review-notnow', 'Not now')
    ],
    menu: isScratch ? getScratchMenu(item) : getShotMenu(item),
    paths: [item.path],
    findings: [],
    stamp: ctx.now,
    ...getThumbFields(item)
  };
}

if (typeof module !== 'undefined') module.exports = { getReviewCard };
