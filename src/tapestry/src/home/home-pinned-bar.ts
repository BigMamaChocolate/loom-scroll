// caps: none
// Tapestry (view): desktop Home, the pinned find / ask / park bar. When the hero's own field reaches the top of the
// feed, the same field (one text, one set of handlers, the same results list) catches there as the phone's rust pill.
// Two inputs share the box's text; whichever is in use is `this.input`, with its own drop (dropEl / dropIn) under
// it. The bar is shown by one class switch each way, decided by a pure function (home-pinned-bar-state.ts) from where
// the field stands; a scroll only asks it again, and the move itself is timed (home-pinned-flight.ts). While the hero
// collapses (its field is moving) the state waits. Not on the phone.
import type { LoomEl } from '../types/dom';
import type { HomePinPartState } from './home-view-state';
const { HERO_MOVE_MS, getIsBarPinned, getIsFieldCaught } = require('./home-pinned-bar-state.ts');
const { syncHeroDrop, clearDropIn } = require('./home-hero-marks.ts');

interface WorkHomePinnedBar extends HomePinPartState {}
class WorkHomePinnedBar {
  // Called once the hero is drawn (its field and drop are in this.input / this.dropEl): adds the bar as the page's
  // first child (sticky, hidden until needed) and starts following the scroll.
  drawPinnedBar(page: LoomEl) {
    this.pinStop();
    if (this.isPhoneHero()) return;
    this.heroBoxParts = { input: this.input, dropEl: this.dropEl, dropIn: this.dropIn };
    const stickyBar = page.createDiv({ cls: 'wh-pinbar' });
    page.insertBefore(stickyBar, page.firstChild);
    const strip = stickyBar.createDiv({ cls: 'wh-pinbar-strip' });
    const input = this.drawHeroBox(strip, true);
    const dropEl = strip.createDiv({ cls: 'wh-drop is-empty' });
    this.pinBar = stickyBar;
    this.pinPill = strip.querySelector('.wh-pinbar-pill');
    this.pinHeroField = page.querySelector('.wh-hero-box');
    this.pinBoxParts = { input, dropEl, dropIn: dropEl.createDiv({ cls: 'wh-drop-in' }) };
    this.boxInUse = 'hero';
    this.isPinOn = false;
    this.pinWasFirst = !!this.first;
    if (!this.pinScrollBound) {
      this.pinScrollBound = true;
      this.registerDomEvent(this.contentEl, 'scroll', () => this.syncPinnedBar(), { passive: true });
    }
  }

  pinStop() {
    if (this.pinTimer) clearTimeout(this.pinTimer);
    this.pinTimer = null;
  }

  // The hero field's top, in px below the top of the scroll area (it can be above it).
  readFieldTop() {
    if (!this.pinHeroField) return Infinity;
    return this.pinHeroField.getBoundingClientRect().top - this.contentEl.getBoundingClientRect().top;
  }

  // The hero is changing between landing and collapsed: its field moves for HERO_MOVE_MS (not when the change is
  // instant), so the catch waits and then reads the field again.
  waitForHero() {
    const isInstant = this.isPinStill?.() || !!this.root?.hasClass('is-static');
    if (isInstant) return;
    this.pinMoveUntil = performance.now() + HERO_MOVE_MS;
    this.pinStop();
    this.pinTimer = setTimeout(() => this.syncPinnedBar(), HERO_MOVE_MS);
  }

  isHeroMoving() {
    return !!this.pinMoveUntil && performance.now() < this.pinMoveUntil;
  }

  // The one place the bar follows its state (a scroll, and the hero switching between landing and collapsed).
  syncPinnedBar() {
    if (!this.pinBar) return;
    const isFirst = !!this.first,
      isHolding = !!this.isPinOn;
    if (this.pinWasFirst === undefined) this.pinWasFirst = isFirst;
    if (this.pinWasFirst !== isFirst) {
      this.pinWasFirst = isFirst;
      this.waitForHero();
    }
    const isPinned = getIsBarPinned({
      isPhone: this.isPhoneHero(),
      isFirst,
      isFieldCaught: getIsFieldCaught({ fieldTop: this.readFieldTop(), isHolding }),
      isHeroMoving: this.isHeroMoving(),
      isHolding
    });
    if (isPinned === isHolding) return;
    this.isPinOn = isPinned;
    if (isPinned) {
      this.pinBar.toggleClass('is-pinned', true); // (shown first, so the focus can land in it)
      this.useBox('pinned');
      this.pinFly?.(true);
    } else {
      this.pinBar.toggleClass('is-pinned', false); // (the pill hides at once, the hero's field takes over)
      if (this.pinFly) this.pinFly(false);
      else this.useBox('hero');
    }
    this.syncDeskTopButton?.(isPinned); // (the back-to-top button follows the pill: home-desktop-top-button.ts)
  }

  // Hands the field over: the text, the mode hint, the results and (if the old field had it) the focus move to the
  // other field. The old field's results are emptied, so nothing shows twice.
  useBox(which: string) {
    const old = this.input,
      parts = which === 'pinned' ? this.pinBoxParts : this.heroBoxParts,
      hasFocus = !!old && document.activeElement === old;
    this.dropEl.addClass('is-empty');
    clearDropIn(this.dropIn);
    this.boxInUse = which;
    this.input = parts.input;
    this.dropEl = parts.dropEl;
    this.dropIn = parts.dropIn;
    this.input.value = this.box.text || '';
    this.syncBox();
    if (this.box.drop) this.drawDrop();
    else syncHeroDrop(this.root); // (the old field's drop was emptied above)
    if (hasFocus) {
      this.input.focus({ preventScroll: true });
      (this.input as unknown as HTMLInputElement).setSelectionRange?.(this.input.value.length, this.input.value.length);
    }
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomePinnedBar };
