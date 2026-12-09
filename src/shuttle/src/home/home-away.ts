// caps: none
// Shuttle: Putting a card away (V1b): the old Later / Keep / Never / done words as a Loom command, so they land in
// `decisions`.
// whHomeAway(how, now) -> { actionId, ctx }. later = back after about a day (20 h); keep = ask again in two weeks;
// never = not again;
// anything else (the "It's done" words) = done. Keep is a `later` with a long end: Loom's own `keep` action only
// records "kept" and would not hide the card.
// Pure; tested in Node (test/home-away.test.js).
const HOUR_MS = 3600000;
const LATER_MS = 20 * HOUR_MS;
const KEEP_MS = 14 * 24 * HOUR_MS;
/**
 * @param {string | undefined} how
 * @param {number} now
 * @returns {{ actionId: string, ctx: { until?: number } }}
 */
function getWhHomeAway(how, now) {
  if (how === 'later') return { actionId: 'later', ctx: { until: now + LATER_MS } };
  if (how === 'keep') return { actionId: 'later', ctx: { until: now + KEEP_MS } };
  if (how === 'never') return { actionId: 'never', ctx: {} };
  return { actionId: 'done', ctx: {} };
}

if (typeof module !== 'undefined') module.exports = { getWhHomeAway };
