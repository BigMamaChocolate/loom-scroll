// caps: none
// Tapestry (view): Home: a slot's placing in stages, one per frame (scroll speed-up). tidePlaceNew (home-tides.ts)
// places a slot, then fits its buttons, clearance, text and words in one go; the measuring forces layouts and cost 30
// to 40 ms a slot. makePlaceStages(view, item) gives the same work as three steps (place; buttons and clearance; text
// and words) so a row waking out of sight (home-tides-window.ts) spends one short step a frame. The steps are the ones
// tidePlaceNew runs, in the same order; a slot whose size is the one it was last fitted at skips the last two
// (home-look-refit.ts). Board rows only (a column's row grows to its words: it is placed whole).
// Tested in Node: tapestry/test/home/home-tides-stages.test.js.
import type { HomeTidePartState } from './home-view-state';
const { pickLookChanged } = require('./home-look-refit.ts');
const { fitLookWords } = require('./home-look-words.ts');
const { fitPictureQuotes, getHasPictureQuote } = require('./home-look-quote-fit.ts');

type Stage = () => void;

/** The three steps that place and fit one tide slot, in order. */
function makePlaceStages(view: HomeTidePartState, item: any): Stage[] {
  let isChanged = false;
  return [
    () => view.tidePlaceItem(item, view.tideWidth(), false),
    () => {
      // (a card with a quote on its picture is fitted on every placing: the placing wrote the quote's size again)
      isChanged = pickLookChanged([item]).length > 0 || getHasPictureQuote(item);
      if (!isChanged) return;
      view.placeCardArtButtons([], false, [item]);
      // (the desktop's quote on a picture shrinks to fit before the clearance reads its words, as home-look-refit.ts
      // does: a tide card's quote ran 24 px, 5 px from the card's top, under the ⋯ button)
      if (!view.isLookPhone?.()) fitPictureQuotes([item]);
      view.keepLookClear([item]);
    },
    () => {
      if (!isChanged) return;
      view.fitLookText([item]);
      view.hideLookButtons([item]);
      fitLookWords([item]);
      view.keepGlyphsClear?.([item]);
    }
  ];
}

if (typeof module !== 'undefined') module.exports = { makePlaceStages };
