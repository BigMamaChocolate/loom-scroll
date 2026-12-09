// caps: none
// Shuttle (view-model): the sign-of-life line in the review card's seat (shots-map.ts hands it the host's `life`).
// ctx.host.review.life = { lastText, stuck: [lines] } (bolts inbox-record/sign-of-life). Not a card with buttons: a
// `shot` card flagged `life` that the view draws as a dot and one quiet line, and one line more per stuck reason.
// No count anywhere, no pop-up, no action.
// getLifeCard(life, ctx) -> a card
// Tested in Node (test/maps/shots-life-card.test.js).
const getLifeCard = (life: { lastText: string; stuck: string[] }, ctx: { now: number }) => ({
  id: 'life',
  key: 'life',
  type: 'shot',
  life: true,
  moment: 'other',
  shape: 'plain',
  size: 'narrow',
  tone: 'teal',
  source: 'Screenshots',
  lastText: life.lastText,
  stuck: life.stuck,
  actions: [],
  paths: [],
  findings: [],
  stamp: ctx.now
});

if (typeof module !== 'undefined') module.exports = { getLifeCard };
