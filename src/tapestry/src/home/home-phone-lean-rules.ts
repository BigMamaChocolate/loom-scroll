// caps: none
// Tapestry (view): Home, the phone card's style from its tags (user, 2026-11-09: "I'd like each tag/type to have a
// leaning towards a style: full body art for one type, a media card for others, a normal card for text, textbox shape
// for quotes, ideas"). The family of each tag is shuttle's table (shuttle/src/home/tag-lean.ts, getCardLean); this
// turns the style it gives into what the phone draws, from looks that already exist:
//   media    -> the phone post with its OWN picture inset (a liked video's thumbnail is its media card); no own picture
//               (or only an Art folder stand-in) -> a normal text card, never an empty frame
//   full     -> the card on its picture, full body (the tide card on art look: the picture behind, the words at the
//               foot over a fade), own picture or Art folder one; no picture -> a normal card
//   textbox  -> the text box card tone (the bright card of the Runner Motif's text box), no stand-in picture
//   normal   -> a normal text card; a picture the note has of its own still sits inset, an Art folder stand-in never
// A leaning, not a rule: the fallback is always the normal card. Pure: no Obsidian, no DOM.
//   getPhoneLean({ leanTags, isQuote, text, pic }) -> { lean, isArtShown, isFullBleed, isTextBox }
// Tested in Node: tapestry/test/home/home-phone-lean-rules.test.js.
const { getCardLean } = require('../../../shuttle/src/home/tag-lean.ts');
const { getTypesWith } = require('./card-type-looks.ts');

type Pic = { path?: string; isArt?: boolean };
type LeanCard = { type?: string; label?: string; leanTags?: string[]; isQuote?: boolean; text?: string; pic?: Pic };
/** Card kinds that lean to the full body picture whatever their tags: Look back (recap) and Thin notes (thin); the
 *  same two when empty, a slot that has only its label. */
const FULL_TYPES: string[] = getTypesWith('phoneFull');
const FULL_LABELS = ['Look back', 'Thin notes'];
type Style = {
  lean: 'media' | 'full' | 'textbox' | 'normal';
  isArtShown: boolean;
  isFullBleed: boolean;
  isTextBox: boolean;
};

/** What the phone draws for a card: its style, whether its picture is drawn, on the full body or inset, and the text
 *  box tone. */
function getPhoneLean(card: LeanCard): Style {
  const pic = card.pic && card.pic.path ? card.pic : null,
    hasOwnPicture = !!pic && !pic.isArt,
    hasPoolArt = !!pic && !!pic.isArt,
    lean = getCardLean({
      tags:
        FULL_TYPES.includes(card.type || '') || FULL_LABELS.includes(card.label || '') ? ['art'] : card.leanTags || [],
      isQuote: !!card.isQuote,
      hasOwnPicture,
      hasPoolArt,
      textLength: (card.text || '').length
    });
  return {
    lean,
    isArtShown: lean === 'full' ? !!pic : hasOwnPicture,
    isFullBleed: lean === 'full',
    isTextBox: lean === 'textbox'
  };
}

if (typeof module !== 'undefined') module.exports = { getPhoneLean, FULL_LABELS, FULL_TYPES };
