// caps: none
// Tapestry (view): Work Home: sizes of the hero and the feed width; the Look 2 rows are placed by home-look-rows.ts.
import type { HomeRestPartState } from './home-view-state';
const { WH_FEED_CAP } = require('./home-constants.ts');
const { getPageInner } = require('../art/look-tokens.ts');

const FEED_WIDTH_UNKNOWN = 1400; // the width used before the page has one (not drawn yet)

/** Below this width (px) the feed is one card to a line (the "narrow" layout). */
const NARROW_AT = 900;

/** Below this width (px) of the Home pane a desktop draws the phone layout too (a phone draws it at any width). */
const PHONE_AT = 900;

/** Whether Home draws the phone layout: on a phone, or in a pane narrower than PHONE_AT. A width of 0 is "not laid
 *  out yet", never a narrow pane. */
function isPhoneLayoutAt(width: number, isPhoneDevice: boolean): boolean {
  return isPhoneDevice || (width > 0 && width < PHONE_AT);
}

/** The layout the feed is built for at this width: the phone's (isPhone: the view's answer, see isPhoneLayoutAt), one
 *  card to a line, or the board's rows. */
function getFeedLayout(width: number, isPhone: boolean): string {
  return isPhone ? 'phone' : width < NARROW_AT ? 'narrow' : 'look';
}

interface WorkHomeLayout extends HomeRestPartState {}
class WorkHomeLayout {
  // The page width changed: the hero's scale (home-hero.ts) and the rows. Crossing 900 px asks for the other layout
  // (home-phone-layout-view.ts); that redraw is debounced, so the old layout is fitted until it runs.
  fit() {
    if (!this.root) return;
    // (a tab that is not showing has no width: its rows are left as they are, and the fit that comes with the width
    // when it shows again finds them already at that width. Reading "no width" as the 1400 px fallback laid every row
    // out again, twice)
    if (this.contentEl && this.contentEl.offsetWidth === 0) return;
    this.keepPaneWidth = (this.contentEl && this.contentEl.offsetWidth) || this.keepPaneWidth; // (home-keep-feed.ts)
    this.checkPhoneLayout();
    this.fitHero();
    this.fitRows();
  }

  // The width the feed has to fill: its container's (the page minus its gutters), the same edges as the hero. Never the
  // feed's own width: the placement sets that, so reading it back keeps an old, narrower width when the window grows.
  getFeedWidth() {
    const room = (this.rest && this.rest.clientWidth) || (this.root && getPageInner(this.root.clientWidth));
    return Math.min(WH_FEED_CAP, room || FEED_WIDTH_UNKNOWN);
  }

  // The width changed: Look 2 re-packs its slots at the new width; below 900 px it redraws as one card to a line.
  // The width placeLook places the rows at: the feed's, once the page's gutter fits the page as wide as it is now (rows
  // and scrollbar in: home-hero.ts). Kept, so a fit at this width has nothing to place (fitRows).
  getPlaceWidth(): number {
    this.fitPageGutter();
    this.lookPlacedW = this.getFeedWidth();
    return this.lookPlacedW;
  }

  // The phone keyboard: with an "Add thought" field open the pane's height changes on many frames while the keyboard
  // rises, and the main cards are as tall as the pane, so placing (or windowing) on each frame resized every card above
  // the reader and the page travelled through the feed. At the same pane width the page is left alone until the field
  // closes; a new width still places. Remembers the width of each phone fit that does place.
  isPhoneKeyboardFit(): boolean {
    if (this.layout !== 'phone') return false;
    const width = this.contentEl && this.contentEl.offsetWidth;
    if (this.noteOpen && width && this.phoneFitW === width) return true;
    this.phoneFitW = width;
    return false;
  }

  // At the width the rows were last placed at (placeLook keeps it) nothing is placed: the open fitted the page three
  // times over. The tide window still looks, since the pane's height may be what changed.
  fitRows() {
    if (!this.feedEl || !this.layout) return;
    if (this.isPhoneKeyboardFit()) return;
    if (this.layout !== 'phone' && this.lookPlacedW === this.getFeedWidth()) {
      this.tideWindow();
      return;
    }
    this.placeLook();
  }
}

if (typeof module !== 'undefined')
  module.exports = { WorkHomeLayout, getFeedLayout, isPhoneLayoutAt, NARROW_AT, PHONE_AT };
