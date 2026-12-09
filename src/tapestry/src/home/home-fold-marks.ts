// caps: none
// Tapestry (view): Home, the mark a phone part wears while a list in it is unfolded, in place of a parent selector that
// looks down the tree (:has). The code that draws or folds a list writes the answer on the part the css already styles:
//   wh-ph-part-has-fold   the part holds a list that can fold (wh-ph-rows-fold) and is not folded now
//                         (not wh-ph-rows-short)
// It is read from the DOM as it is, so calling it again changes nothing; every part around the list is marked, as the
// old selector matched every part around it.
const PART = '.wh-ph-part';
const HAS_FOLD = 'wh-ph-part-has-fold';
const UNFOLDED = '.wh-ph-rows-fold:not(.wh-ph-rows-short)';

/** The part around the element, or null (a fake element in a test has no closest). */
function getPartAround(element: any): any {
  return element && typeof element.closest === 'function' ? element.closest(PART) : null;
}

/** Marks the part (and each part around it) that holds an unfolded list now. Called wherever a list is drawn or
 *  folds. */
function markFoldedRows(list: any) {
  let part = getPartAround(list);
  while (part) {
    part.classList.toggle(HAS_FOLD, !!part.querySelector(UNFOLDED));
    part = getPartAround(part.parentElement);
  }
}

if (typeof module !== 'undefined') module.exports = { markFoldedRows, HAS_FOLD };
