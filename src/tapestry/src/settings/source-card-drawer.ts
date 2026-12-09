// caps: none
// Tapestry (view): draws the sample cards of the Colours picture with the card drawing Home itself uses (the Home
// view's drawCard and its button, chip and body methods, mixed into a small stand-in), fed made-up cards from
// feed-picture-cards.ts. The stand-in has no plugin of its own: no note, label or picture of the user's reaches it.
// drawSampleCards(parent, cards, options): draws the cards into `parent`, in a copy of Home's look classes.
// Tested in Node: tapestry/test/settings/source-card-drawer.test.js.
const { WorkHomeCards } = require('../home/home-cards.ts');
const { WorkHomeDrop } = require('../home/home-drop.ts');
const { WorkHomeCardNote } = require('../home/home-card-note.ts');
const { mixInMethods } = require('../home/home-mix-methods.ts');
const { isPhoneDevice } = require('../home/home-constants.ts');

class SampleCardDrawer {
  plugin = { labelFor: () => null, imageUrl: () => '', home: null, settings: {} };

  // (the sample cards belong to the settings window, not to a Home pane: they follow the device, as they always did)
  isPhoneHero(): boolean {
    return isPhoneDevice();
  }
}
mixInMethods(SampleCardDrawer, [WorkHomeCards, WorkHomeDrop, WorkHomeCardNote]);

/** Draws each sample card as Home would (words only, no buttons). @returns the wrapper */
function drawSampleCards(parent: any, cards: any[]): any {
  const wrapper = parent.createDiv({ cls: 'wh-home wh-look wh-l2-still wh-pg-cards' });
  const drawer = new SampleCardDrawer();
  for (const card of cards) {
    const article = (drawer as any).drawCard(wrapper, card);
    article.addClass('wh-l2-card'); // (Look 2 puts this on every card of Home; its type rules hang on it)
  }
  return wrapper;
}

if (typeof module !== 'undefined') module.exports = { drawSampleCards };
