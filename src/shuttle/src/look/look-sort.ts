// caps: none
// Shuttle (view model): the look of the "Sort this note?" card type. Joined onto WH_FEED_TYPE_LOOKS by look.ts (kept
// apart so look.ts does not grow).
// WH_SORT_LOOKS -> [one feed-type look], same shape as the entries of WH_FEED_TYPE_LOOKS.

const WH_SORT_LOOKS = [
  { id: 'sort', name: 'Sort this note?', source: 'Sorting', short: 'Sorting', shape: 'plain', usual: 'teal' }
];

if (typeof module !== 'undefined') module.exports = { WH_SORT_LOOKS };
