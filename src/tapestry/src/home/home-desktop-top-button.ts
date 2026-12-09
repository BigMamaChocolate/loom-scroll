// caps: none
// Tapestry (view): desktop Home, the back-to-top button: a round button at the bottom right of the Home pane, shown
// only while the pinned pill is pinned (home-pinned-bar.ts switches it with the pill). It is the phone's button
// (home-phone-top-button.ts: same look, same pop-in) with the phone's scroll (scrollToTop, home-scroll-top-view.ts) and
// none of the phone's pulse. The dock is a child of the Home root after the page (full width of the pane), sticks to
// the foot of the scroll area, and the button hangs off it 20 px from the right and bottom edges; the page's height
// does not change. Tested in Node: tapestry/test/home/home-desktop-top-button.test.js.
import type { LoomEl } from '../types/dom';
import type { HomePinPartState } from './home-view-state';
const { scrollToTop } = require('./home-scroll-top-view.ts');
const { isReducedMotion } = require('./home-constants.ts');
const { drawTopArrow } = require('./home-top-arrow-icon.ts');

interface HomeDesktopTopButton extends HomePinPartState {}
class HomeDesktopTopButton {
  // Drawn once per draw, after the page (desktop only: the phone has its own).
  drawDeskTopButton(root: LoomEl) {
    this.deskDock = root.createDiv({ cls: 'wh-dk-topdock' });
    this.deskUp = this.deskDock.createEl('button', {
      cls: 'wh-dk-up',
      attr: { type: 'button', 'aria-label': 'Back to the top', tabindex: '-1' }
    });
    drawTopArrow(this.deskUp);
    this.registerDomEvent(this.deskUp, 'click', () =>
      scrollToTop(this.contentEl, {
        isStill: isReducedMotion() || !!this.root.hasClass('wh-l2-still'),
        owner: this
      })
    );
  }

  // The pill pinned or let go: the button pops in or out, and is in the tab order only while it shows.
  syncDeskTopButton(isPinned: boolean) {
    if (!this.deskDock) return;
    this.deskDock.toggleClass('is-pinned', isPinned);
    this.deskUp.setAttr('tabindex', isPinned ? '0' : '-1');
  }
}

if (typeof module !== 'undefined') module.exports = { HomeDesktopTopButton };
