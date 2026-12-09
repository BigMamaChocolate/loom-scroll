// caps: none
// Tapestry (view): Home, which layout the page is drawn in. The phone layout is drawn on a phone, and on a desktop when
// the Home pane (the view's contentEl) is narrower than PHONE_AT (home-layout.ts). The view asks once per fit and keeps
// the answer in `isPhoneLayout`; the root carries `wh-ph-on` while it is on, and the phone css hangs off that class.
// Crossing the width (either way) redraws the whole page once, after the pane has been still for a moment: the phone
// hero is other DOM than the desktop hero. The opening does not play again. Tested in Node:
// tapestry/test/home/home-phone-layout-view.test.js.
import type { HomePhonePartState } from './home-view-state';
const { isPhoneLayoutAt } = require('./home-layout.ts');
const { isPhoneDevice } = require('./home-constants.ts');

/** The pane must stay this long (ms) at its new side of the width before the page is drawn again. */
const SWITCH_WAIT_MS = 150;

/** The hero's own fields: the phone hero and the desktop hero each set theirs when they are drawn. */
const HERO_FIELDS = [
  'phoneHero',
  'phonePill',
  'phoneDock',
  'phoneUp',
  'cue',
  'heroHead',
  'artLayer',
  'tagFilterButton',
  'tagFilterList',
  'greetWord2',
  'waitEl'
];

interface HomePhoneLayout extends HomePhonePartState {}
class HomePhoneLayout {
  // The layout the pane asks for now. A pane that is not laid out (its tab is hidden) keeps the layout it has.
  readPhoneLayout(): boolean {
    const width = (this.contentEl && this.contentEl.offsetWidth) || 0;
    if (!width && this.isPhoneLayout !== undefined) return this.isPhoneLayout;
    return isPhoneLayoutAt(width, isPhoneDevice());
  }

  // The first answer, before the first draw (onOpen): the page is never drawn in the wrong layout first.
  startPhoneLayout() {
    this.isPhoneLayout = this.readPhoneLayout();
    this.contentEl.toggleClass('wh-ph-host', this.isPhoneLayout); // (the host's own mark: the css reads it, not :has)
  }

  // From fit(): the pane is on the other side of the width than the page was drawn for, so a redraw is due.
  checkPhoneLayout() {
    if (this.readPhoneLayout() === this.isPhoneLayout) return;
    window.clearTimeout(this.phoneSwitchTimer);
    this.phoneSwitchTimer = window.setTimeout(() => this.switchPhoneLayout(), SWITCH_WAIT_MS);
  }

  // No redraw waits when the view closes.
  stopPhoneLayout() {
    window.clearTimeout(this.phoneSwitchTimer);
    this.phoneSwitchTimer = 0;
  }

  // The pane stayed on the other side: the whole page is drawn again in that layout (hero, feed, end), with the text
  // in the box, the open results and the scroll place kept. Nothing is bound twice: the page's own listeners (scroll,
  // the observer, the clock) live on the view and read the fields below, and everything else is on elements that go.
  switchPhoneLayout() {
    this.phoneSwitchTimer = 0;
    if (!this.root || !this.contentEl) return;
    const isPhone = this.readPhoneLayout();
    if (isPhone === this.isPhoneLayout) return;
    const scrollTop = this.contentEl.scrollTop,
      isReplay = !!this.isOpeningPlaying(); // (a pane still settling at launch flips layout mid-roll)
    this.clearOldPage(isPhone);
    this.draw();
    this.applyLook(); // (the new hero's pictures)
    this.restoreBox();
    this.fit();
    this.syncHero();
    if (this.contentEl.scrollTop !== scrollTop) this.contentEl.scrollTop = scrollTop;
    // the roll was cut off unseen: it plays again on the new page (the once-per-launch flag was spent on the old one)
    if (isReplay) this.playOpening(true).catch((error: unknown) => console.error('Home: the opening failed', error));
  }

  // The old page goes: what plays on it stops, its hero's fields are forgotten and the root takes the new layout.
  clearOldPage(isPhone: boolean) {
    this.endOpening(); // (an opening in progress ends cleanly; it is not played again)
    this.stopMediaPlayer?.();
    this.phoneMicroStop();
    this.stopGlyphMotion?.(); // (the old page's glyphs are gone: the new page watches its own)
    this.holdHero(); // (the scroll events of the redraw are ignored)
    this.isPhoneLayout = isPhone;
    this.root.empty();
    this.root.removeClass('wh-art-editing'); // (an open picture edit goes with the page it was on)
    for (const name of HERO_FIELDS) this[name] = null;
    this.clockText = this.dayText = this.greetKey = undefined; // (the new hero sets its text without a roll)
    this.first = false; // (the phone has no landing; the desktop one is found again by syncHero)
    this.root.toggleClass('wh-ph-on', isPhone);
    this.contentEl.toggleClass('wh-ph-host', isPhone);
    this.root.removeClass('is-first');
  }

  // The new page shows what the old one showed: the words in the box, the open results, the waiting cards' line.
  restoreBox() {
    if (this.input) this.input.value = this.box.text || '';
    if (this.box.drop) this.drawDrop();
    if (this.waiting && this.waiting.length) this.drawWaiting();
  }
}

if (typeof module !== 'undefined') module.exports = { HomePhoneLayout, SWITCH_WAIT_MS };
