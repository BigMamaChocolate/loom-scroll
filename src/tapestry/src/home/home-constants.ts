// caps: none
// Tapestry (view): Work Home: sizes, names of months and days, and the small helpers its drawing files share.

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
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const isReducedMotion = () =>
  typeof window !== 'undefined' &&
  !!(
    (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    (document.body && document.body.classList.contains('is-reduced-motion'))
  );
// The device is a phone (Obsidian's own Platform.isPhone). Phone layout = a phone, or a Home pane under 900 px: the
// view decides that (home-phone-layout-view.ts, isPhoneHero); this is only the device half, for what is about the
// device itself. Outside Obsidian (tests) there is no Platform: not a phone.
const isPhoneDevice = (): boolean => {
  try {
    return !!require('obsidian').Platform.isPhone;
  } catch {
    return false;
  }
};
// the feed is never wider than this, however wide the page (home-layout.ts)
const WH_FEED_CAP = 1660;

if (typeof module !== 'undefined')
  module.exports = {
    MONTHS,
    DAYS,
    isReducedMotion,
    isPhoneDevice,
    WH_FEED_CAP
  };
