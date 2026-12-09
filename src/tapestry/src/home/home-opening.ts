// caps: none
// Tapestry (view): Home: the opening's pure side. The greeting spot says LOOM (second word hidden), then by itself
// the L rolls to G and the M to D (the OO never moves) while the second word fades in; on the phone the date, the
// time, the search bar and the cards rise in after it (user, 2026-11-23: no big centred LOOM, no shrink or move, no
// 3 seconds; keep the roll, under 1.5 s).
// ONE timing table per screen (ms from the start) that the css reads through css variables set on the root, which
// opening plays (LOOM in place, a plain rise, or nothing), which cards cascade, and the once-per-app-launch flag. No
// DOM here.

/** The pieces every opening shares, in ms. */
const OPENING = {
  fadeAt: 0,
  fadeMs: 120,
  rollMs: 300,
  riseMs: 350,
  endMarginMs: 60,
  cardStepMs: 40,
  cardMs: 240
};

/** The desktop opening, in ms from the start: LOOM fades in already in the greeting's place at its own size (0-300) and
 * sits there alone (the second word is hidden) to 600, then by itself the L rolls to G 600-900 and the M to D 700-1000,
 * and the second word fades in as the roll starts (600-950); with its end margin the class comes off at 1060 ms, under
 * the 1.5 s law (user, 2026-11-24: the second word comes in with the roll, not after it). */
const IN_PLACE = {
  fadeMs: 300,
  rollAAt: 600,
  rollBAt: 700,
  word2At: 600
};

/** The phone opening, in ms from the start (the law: under 1.5 s, cards on show): LOOM shows in the greeting's place
 * (0-160) and sits there alone (the second word is hidden), then by itself the L rolls to G 400-700 and the M to D
 * 440-740 while the second word fades in at 400; the date, the time and the search bar rise in, and the cards one
 * after another, the last of them done about 1.1 s in. */
const PHONE_IN_PLACE = {
  fadeMs: 160,
  rollAAt: 400,
  rollBAt: 440,
  word2At: 400,
  dateAt: 550,
  timeAt: 560,
  pillAt: 570,
  cardsAt: 580
};

/** The plain rise (the first greeting word is not GOOD): the greeting's two words rise, no wordmark. The phone's other
 * pieces and cards follow at once. */
const RISE = { word1At: 0, word2At: 80 };
const PHONE_RISE = { ...RISE, dateAt: 120, timeAt: 200, pillAt: 280, cardsAt: 370 };

/** A card that starts this many px above the scroll area's foot has fully entered (css: tp-ph-enter's range). */
const ENTRY_PX = 140;

let isPlayed = false;

/** @returns {boolean} the opening has started in this app launch (the flag lives as long as the plugin's code) */
function hasOpeningPlayed(): boolean {
  return isPlayed;
}

function markOpeningPlayed(): void {
  isPlayed = true;
}

/** (tests) put the flag back */
function resetOpeningPlayed(): void {
  isPlayed = false;
}

/** @returns {'inplace'|'rise'|'none'} which opening plays: none when it already played in this launch or motion is
 * reduced; when the greeting starts with GOOD (its linked OO is the wordmark's) LOOM in place, on the phone and the
 * desktop alike; else a plain rise */
function getOpeningKind({
  hasPlayed,
  isStill,
  firstWord
}: {
  hasPlayed: boolean;
  isStill: boolean;
  firstWord: string;
}) {
  if (hasPlayed || isStill) return 'none';
  return firstWord.toUpperCase() === 'GOOD' ? 'inplace' : 'rise';
}

const getMs = (value: number): string => value + 'ms';

/** @returns the css custom properties (name -> value) for a kind: the table in ms, for the css to read */
function getOpeningVars(kind: string, isPhone = false): Record<string, string> {
  const isRise = kind === 'rise';
  const times = isPhone ? (isRise ? PHONE_RISE : PHONE_IN_PLACE) : isRise ? RISE : IN_PLACE;
  const place = isPhone ? PHONE_IN_PLACE : IN_PLACE;
  const vars: Record<string, string> = {
    '--wh-wm-fade-ms': getMs(isRise ? OPENING.fadeMs : place.fadeMs),
    '--wh-wm-roll-a-at': getMs(place.rollAAt),
    '--wh-wm-roll-b-at': getMs(place.rollBAt),
    '--wh-wm-roll-ms': getMs(OPENING.rollMs),
    '--wh-wm-word1-at': getMs(isRise ? RISE.word1At : OPENING.fadeAt),
    '--wh-wm-word2-at': getMs(times.word2At),
    '--wh-wm-rise-ms': getMs(OPENING.riseMs)
  };
  if (!isPhone) return vars;
  const phoneTimes = isRise ? PHONE_RISE : PHONE_IN_PLACE;
  return {
    ...vars,
    '--wh-wm-date-at': getMs(phoneTimes.dateAt),
    '--wh-wm-time-at': getMs(phoneTimes.timeAt),
    '--wh-wm-pill-at': getMs(phoneTimes.pillAt),
    '--wh-wm-card-at': getMs(phoneTimes.cardsAt),
    '--wh-wm-card-step': getMs(OPENING.cardStepMs),
    '--wh-wm-card-ms': getMs(OPENING.cardMs)
  };
}

/** @param kind the opening @param cardCount cards in the cascade (phone) @param isPhone the phone plays the rest too
 * @returns {number} ms after which the opening's class comes off: the last piece's end plus a margin */
function getOpeningEndMs(kind: string, cardCount = 0, isPhone = false): number {
  const isRise = kind === 'rise';
  if (!isPhone) {
    const word2At = isRise ? RISE.word2At : IN_PLACE.word2At;
    const rollEnd = isRise ? 0 : IN_PLACE.rollBAt + OPENING.rollMs;
    return Math.max(word2At + OPENING.riseMs, rollEnd) + OPENING.endMarginMs;
  }
  const times = isRise ? PHONE_RISE : PHONE_IN_PLACE;
  if (cardCount < 1) return times.pillAt + OPENING.riseMs + OPENING.endMarginMs;
  return times.cardsAt + (cardCount - 1) * OPENING.cardStepMs + OPENING.cardMs + OPENING.endMarginMs;
}

/** @param tops each card's top edge (viewport px) @param edge the card must start above this line to cascade (it has
 * fully entered)
 * @returns {number[]} per card its place in the cascade (0 = first, top card first), or -1 when it stays on its scroll
 * timeline */
function getCascadeOrder({ tops, edge }: { tops: number[]; edge: number }): number[] {
  const members = tops
    .map((top, index) => ({ top, index }))
    .filter((card) => card.top < edge)
    .sort((first, second) => first.top - second.top || first.index - second.index);
  const order = tops.map(() => -1);
  members.forEach((card, place) => (order[card.index] = place));
  return order;
}

if (typeof module !== 'undefined')
  module.exports = {
    OPENING,
    IN_PLACE,
    PHONE_IN_PLACE,
    RISE,
    PHONE_RISE,
    ENTRY_PX,
    hasOpeningPlayed,
    markOpeningPlayed,
    resetOpeningPlayed,
    getOpeningKind,
    getOpeningVars,
    getOpeningEndMs,
    getCascadeOrder
  };
