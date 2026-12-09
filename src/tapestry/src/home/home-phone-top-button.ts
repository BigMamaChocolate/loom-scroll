// caps: none
// Tapestry (view): Home, the phone's back-to-top button: a round button at the bottom right of the screen, above
// Obsidian's bottom bar or the safe area (readBottomCover, home-hero-phone.ts), shown only while the search pill is
// caught (the pill's `is-caught` is mirrored on the dock). It is the caret that used to sit in the pill: the same
// behaviour (scrollPhoneToTop: all the way up, then the OO pulses), the same pop-in. The dock is the last child of the
// page and sticks to the bottom of the scroll area; the button hangs off it, so nothing is added to the page's height.
// Tested in Node: tapestry/test/home/home-phone-top-button.test.js.
import type { HomePhonePartState } from './home-view-state';
const { drawTopArrow } = require('./home-top-arrow-icon.ts');

interface HomePhoneTopButton extends HomePhonePartState {}
class HomePhoneTopButton {
  // Drawn once, after the feed (a direct child of the page: position: sticky holds for the whole page).
  drawPhoneTop(page: any) {
    this.phonePage = page;
    this.phoneDock = page.createDiv({ cls: 'wh-ph-topdock' });
    this.phoneUp = this.phoneDock.createEl('button', {
      cls: 'wh-ph-up',
      attr: { type: 'button', 'aria-label': 'Back to the top', tabindex: '-1' }
    });
    drawTopArrow(this.phoneUp);
    this.registerDomEvent(this.phoneUp, 'click', () => this.scrollPhoneToTop());
    this.fitPhoneTop();
  }

  // The button sits this far above the foot of the scroll area: what covers the foot now (the bar shows and hides).
  fitPhoneTop() {
    if (!this.phoneDock || !this.readBottomCover) return;
    const cover = this.readBottomCover() + 'px';
    this.phoneDock.style.setProperty('--wh-ph-cover', cover);
    this.phonePage?.style.setProperty('--wh-ph-cover', cover); // (the page's foot padding clears the same cover)
  }
}

if (typeof module !== 'undefined') module.exports = { HomePhoneTopButton };
