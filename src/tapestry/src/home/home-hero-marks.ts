// caps: none
// Tapestry (view): Home hero, the marks the css reads in place of descendant-state selectors. The hero look depends on
// two things deep in its own tree: whether the picture window holds the user's own picture, and whether the search drop
// under the hero is open and how many rows it holds. The css used to ask the tree (a parent selector that looks down);
// now the code that changes the tree writes the answer on the element the css already styles:
//   wh-no-own-img      on the picture window (.wh-hero-win) while no own picture is in it (markHeroPicture)
//   wh-drop-open       on the root while the hero panel's drop is not empty, with the inline values --wh-drop-base,
//                      --wh-drop-hits and --wh-drop-extra the row below the hero reads for its height (syncHeroDrop)
//   wh-has-answer      on the drop's inner box (.wh-drop-in) while an Ask answer is drawn in it (markDropAnswer); every
//                      way the box is emptied goes through clearDropIn, which clears it
// Both are read from the DOM as it is, so calling them again changes nothing; a closed drop clears every one of them.
import type { LoomEl } from '../types/dom';

const NO_OWN_IMG = 'wh-no-own-img';
const DROP_OPEN = 'wh-drop-open';
const HAS_ANSWER = 'wh-has-answer';
const DROP_BASE = '--wh-drop-base';
const DROP_HITS = '--wh-drop-hits';
const DROP_EXTRA = '--wh-drop-extra';
const BASE_WITH_KEYS = '96px'; // (the matches' label and key line are drawn)
const BASE_CAP = 'var(--wh-drop-cap)'; // (not a find list: an answer, a parked line, a note)
const MAX_HITS = 6; // (the rows the old css counted: 6 matches, 8 other rows)
const MAX_EXTRA = 8;

/** The row's place among its parent's children, counted from 1 (what :nth-child counts). */
function getPlace(row: Element): number {
  return Array.prototype.indexOf.call((row.parentElement as Element).children, row) + 1;
}

/** The biggest place up to `max` that some row of `rows` holds (0 for none). */
function getRowCount(rows: Element[], max: number): number {
  const places = new Set(rows.map(getPlace));
  let count = 0;
  for (let place = 1; place <= max; place++) if (places.has(place)) count = place;
  return count;
}

/** The hero drop's numbers, or null while the hero panel's drop is empty (or there is no hero panel: the phone). */
function readHeroDrop(root: Pick<Element, 'querySelector'>) {
  const drop = root.querySelector('.wh-hero-panel .wh-drop:not(.is-empty)');
  if (!drop) return null;
  const hasList = !!root.querySelector('.wh-hero-panel .wh-results-list');
  const listRows = (listSelector: string) => Array.from(drop.querySelectorAll(listSelector + ' .wh-row'));
  let base = BASE_CAP;
  if (hasList) base = drop.querySelector('.wh-results-keys') ? BASE_WITH_KEYS : '';
  return {
    base,
    hits: getRowCount(listRows(".wh-results-list[role='listbox']"), MAX_HITS),
    extra: getRowCount(listRows(".wh-results-list:not([role='listbox'])"), MAX_EXTRA)
  };
}

/** Writes the drop's open class and numbers on the root (and clears them when the drop is closed). Called after every
 *  change to the hero's drop or to the hero itself. A root that is not there (a closed view) is left alone. */
function syncHeroDrop(root: LoomEl | null | undefined) {
  if (!root || typeof root.querySelector !== 'function') return;
  const state = readHeroDrop(root);
  root.toggleClass(DROP_OPEN, !!state);
  const values: Array<[string, string]> = state
    ? [
        [DROP_BASE, state.base],
        [DROP_HITS, String(state.hits)],
        [DROP_EXTRA, String(state.extra)]
      ]
    : [];
  for (const name of [DROP_BASE, DROP_HITS, DROP_EXTRA]) {
    const found = values.find((pair) => pair[0] === name);
    // (an empty base is the css default, 42 px: a find list without the key line)
    if (found && found[1]) root.style.setProperty(name, found[1]);
    else root.style.removeProperty(name);
  }
}

/** Marks the picture window (the layer's parent) while its layer holds no own picture. Called after the layer is
 *  painted. */
function markHeroPicture(layer: LoomEl | null | undefined) {
  const win = layer && layer.parentElement;
  if (!layer || !win || typeof layer.querySelector !== 'function') return;
  win.classList.toggle(NO_OWN_IMG, !layer.querySelector('.wh-own-img'));
}

/** The drop's inner box holds an answer now (the css gives a phone's answer its whole height). */
function markDropAnswer(element: LoomEl) {
  element.addClass(HAS_ANSWER);
}

/** The drop's inner box emptied: what it was marked for goes with its content. */
function clearDropIn(element: LoomEl) {
  element.empty();
  element.removeClass(HAS_ANSWER);
}

if (typeof module !== 'undefined')
  module.exports = {
    readHeroDrop,
    syncHeroDrop,
    markHeroPicture,
    markDropAnswer,
    clearDropIn,
    NO_OWN_IMG,
    DROP_OPEN
  };
