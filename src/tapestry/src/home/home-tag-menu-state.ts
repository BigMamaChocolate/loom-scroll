// caps: none
// Tapestry (view): Home, the phone's topic filter: which dropdown is open under the search pill. The topic list and
// the Find / Ask / Park results share the one place under the pill, so only one is open at a time.
//   getNextMenu(menu, event) -> the menu after the event
//   menu: 'none' | 'topics' | 'results'
//   event: 'filter-tap' (the filter icon), 'results-open', 'results-close', 'outside' (a tap elsewhere), 'pick'
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tag-menu-state.test.js.

type Menu = 'none' | 'topics' | 'results';

/** The menu open after `event`. A tap outside closes only the topic list: the results close by their own rules. */
function getNextMenu(menu: Menu, event: string): Menu {
  if (event === 'filter-tap') return menu === 'topics' ? 'none' : 'topics';
  if (event === 'results-open') return 'results';
  if (event === 'results-close') return menu === 'results' ? 'none' : menu;
  if (event === 'outside' || event === 'pick') return menu === 'topics' ? 'none' : menu;
  return menu;
}

if (typeof module !== 'undefined') module.exports = { getNextMenu };
