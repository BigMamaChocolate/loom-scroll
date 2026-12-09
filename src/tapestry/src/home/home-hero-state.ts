// caps: none
// (the numbers are the Motion board's hero numbers: design-pack/look2/make-look.js, HERO and the landing rules)
// Tapestry (view): Home, Look 2 hero: when it collapses and how big the landing is. Pure; the DOM work is
// home-hero.ts. The hero is never scroll-linked: it switches once past COLLAPSE_AT and the CSS transition moves it.

const COLLAPSE_AT = 40; // px of scroll past which the hero collapses
const LANDING_AT = 4; // px of scroll at or under which it is the landing again (between the two it keeps its state)
const BOARD_W = 1480; // the width the hero is drawn at; narrower pages scale it
const MIN_ZOOM = 0.2; // a 334 px phone page needs 0.226; a floor of 0.3 left the hero 110 px wider than the page
const STATIC_BELOW = 900; // under this width the hero is the static end state

const PINNED_HOLD = 600; // px the pinned hero holds, twice (collapse, then open)
const THOUSAND = 1000; // (zoom is kept to three decimals)
const LANDING_TEXT_GAP = 20;
const GOOD_OO_END = 3; // (GOOD: G | OO | D)
const HOURS_ON_CLOCK = 12;
const DAY_LETTERS = 3;
const MINUTE_DIGITS = 2;
const DIGIT_ZERO = '0';
const ROW_TOP = 88; // the row label's height, as the feed rows
const WINDOW_H = 560; // the collapsed panel's height

const HERO = {
  panelW: BOARD_W,
  panelH: 840,
  discD: 480,
  discBase: 320,
  discShift: 970,
  sectionH: ROW_TOP + PINNED_HOLD + PINNED_HOLD, // the row while the pinned hero holds
  durMs: 1200,
  ease: 'cubic-bezier(.22,.61,.36,1)',
  pictureDelayS: 0.25,
  cueDelayS: 0.9
};

type HeroState = 'landing' | 'collapsed';

/** @param {number} scrollTop the page's scroll @param {HeroState} current the state now
 * @returns {HeroState} collapsed past 40 px, landing again at 0 to 4 px, unchanged in between */
function getLookHeroState(scrollTop: number, current: HeroState): HeroState {
  if (scrollTop > COLLAPSE_AT) return 'collapsed';
  if (scrollTop <= LANDING_AT) return 'landing';
  return current;
}

/** @param {number} width the page's width in px @returns the scale of the hero and its landing sizes (design px) */
function getLookHeroSizes(width: number) {
  const zoom = Math.min(1, Math.max(MIN_ZOOM, Math.round((width / BOARD_W) * THOUSAND) / THOUSAND));
  return {
    zoom,
    sectionH: HERO.sectionH,
    landing: {
      panelW: HERO.panelW,
      panelH: HERO.panelH,
      discScale: HERO.discD / HERO.discBase,
      discShift: HERO.discShift,
      textShift: HERO.panelH - WINDOW_H - LANDING_TEXT_GAP,
      pinH: ROW_TOP + HERO.panelH,
      headShift: ROW_TOP, // no row header on the landing: the panel and disc rise by this (the greeting stays)
      panelFullH: ROW_TOP + HERO.panelH // and the panel grows to fill it
    }
  };
}

/** @returns {boolean} true when the hero is the collapsed end state with no motion (phone, or no scroll timelines) */
function isLookHeroStatic(width: number, hasTimeline: boolean): boolean {
  return width < STATIC_BELOW || !hasTimeline;
}

// ---------- the phone hero (type on the ground: date, time, greeting, the search pill that catches at the top) ---
/** @param contentBottom the scroll area's bottom edge, barTop Obsidian's bottom bar's top edge (null: no bar), safe the
 * safe area's bottom inset @returns {number} how many px of the area's foot are covered */
function getBottomCover({
  contentBottom,
  barTop,
  safe
}: {
  contentBottom: number;
  barTop: number | null;
  safe: number;
}) {
  if (barTop !== null && contentBottom <= barTop) return 0; // the area already ends above the bar
  const barCover = barTop === null ? 0 : contentBottom - barTop;
  return Math.max(barCover, safe);
}

// the sticky search pill: its size, the strip above it when caught, where the results start, and the results' rows
const PHONE_PIN = {
  pillH: 48,
  stickTop: 0, // the wrapper's css `top`: the pill sits (strip) px under the scroll area's top when caught
  strip: 10, // the page-coloured strip above the pill
  resultsTop: 62, // the results start this far under the scroll area's top once the pill is caught (strip + pill + 4)
  rowH: 48,
  maxMatches: 4,
  askAndPark: 2 // the rows that are always kept
};

/** @param pin scrollTop; pillTop (where the pill's wrapper naturally sits in the scroll content); stickTop (css top)
 * @returns {boolean} true once the page is scrolled to where the wrapper meets its sticky place: the pill is caught */
function getPhoneIsCaught(pin: { scrollTop: number; pillTop: number; stickTop: number }): boolean {
  return pin.scrollTop > 0 && pin.scrollTop >= pin.pillTop - pin.stickTop;
}

/** @returns {number} where to scroll so the pill is at its sticky place (typing): never above the top */
function getPhoneTypeScroll(pillTop: number, stickTop: number): number {
  return Math.max(0, pillTop - stickTop);
}

/** @param hitCount title matches found @param room px from the results' top to the keyboard's top
 * @returns {{matches: number}} how many matches show: up to 4, as many as fit above the keyboard, Ask and Park kept */
function getPhoneResultRows(hitCount: number, room: number, keptRows: number = PHONE_PIN.askAndPark) {
  const fit = Math.floor(room / PHONE_PIN.rowH) - keptRows;
  return { matches: Math.max(0, Math.min(hitCount, PHONE_PIN.maxMatches, fit)) };
}

const GOOD = 'GOOD';

/** @param {string} greeting e.g. "Good afternoon" @returns the phone greeting: the two words in capitals (word1,
 * word2), whether the first is GOOD, its parts G | OO | D (the font links the two O's, so they stay one piece) and
 * the whole greeting for a screen reader */
function getPhoneGreeting(greeting: string) {
  const [first = '', second = ''] = greeting.split(' '),
    word1 = first.toUpperCase(),
    isGood = word1 === GOOD;
  return {
    word1,
    word2: second.toUpperCase(),
    isGood,
    parts: isGood ? [word1.charAt(0), word1.slice(1, GOOD_OO_END), word1.slice(GOOD_OO_END)] : [],
    label: greeting
  };
}

// (the search box's placeholder and aria text are the plugin's box words: home-box-words-*.ts, home-ask-off.ts)

const getShort = (name: string): string => name.slice(0, DAY_LETTERS);

/** The disc's three lines (2:41 / PM / Wed · 21 Oct) from a date, with the day and month names given. */
function getHeroClock(date: Date, days: string[], months: string[]) {
  const hour = date.getHours() % HOURS_ON_CLOCK || HOURS_ON_CLOCK,
    minute = String(date.getMinutes()).padStart(MINUTE_DIGITS, DIGIT_ZERO);
  return {
    time: `${hour}:${minute}`,
    period: date.getHours() < HOURS_ON_CLOCK ? 'AM' : 'PM',
    dayLine: `${getShort(days[date.getDay()])} · ${date.getDate()} ${getShort(months[date.getMonth()])}`
  };
}

if (typeof module !== 'undefined')
  module.exports = {
    COLLAPSE_AT,
    LANDING_AT,
    BOARD_W,
    ROW_TOP,
    HERO,
    getLookHeroState,
    getLookHeroSizes,
    isLookHeroStatic,
    getBottomCover,
    PHONE_PIN,
    getPhoneIsCaught,
    getPhoneTypeScroll,
    getPhoneResultRows,
    getPhoneGreeting,
    getHeroClock
  };
