// caps: none
// Tapestry (view): Work Home, Look 2 hero: the switch between landing and collapsed, and the hero's scale. One class
// swap per change of state (home-hero-state.ts decides); the CSS transition does the motion. Never scroll-linked.
import type { HomeHeroState } from './home-view-state';
const { getLookHeroState, getLookHeroSizes, isLookHeroStatic, LANDING_AT } = require('./home-hero-state.ts');
const { getScrollBehavior, updatePhoneParallax } = require('./home-hero-phone.ts');
const { getPageGutter, getPageInner, LOOK_HERO_CLOCK_SIZE } = require('../art/look-tokens.ts');
const { startTimeout, startFrame } = require('../pieces/owned-timers.ts');

// (the shared fields and the other parts' methods come from home-view-state.ts)
interface WorkHomeHero extends HomeHeroState {}
class WorkHomeHero {
  // A first visit: the start card is unfinished. The desktop then opens with the hero already small, so the card is
  // on screen (pick G). Only the state the first draw starts in; the hero itself is untouched.
  isStartOpen() {
    return !!this.plugin.startCard?.getCard();
  }

  // A first visit opens small, so the start card sits just under the held hero: the page starts at the end of the
  // hero's hold (the hold is the row's height beyond the pinned hero; none where the hero is static).
  showStartCard() {
    const row = this.root.querySelector('.wh-hero-row'),
      pin = this.root.querySelector('.wh-hero-pin');
    if (!this.holdSmall || !row || !pin) return;
    const hold = row.getBoundingClientRect().height - pin.getBoundingClientRect().height;
    if (hold > 0) this.contentEl.scrollTop = hold;
  }

  // The scroll listener: only a change of state touches the DOM, and a running transition is never restarted.
  onHeroScroll() {
    if (this.heroHeld) return; // a scroll event during a redraw reads a page that is briefly empty: ignored
    // (a small first open is held while the page stays at the top; scrolled away, the usual states rule)
    const isAway = getLookHeroState(this.contentEl.scrollTop, 'collapsed') !== 'landing';
    if (this.holdSmall && isAway) this.holdSmall = false;
    if (this.phoneHero) {
      this.onPhoneScroll(); // (home-hero-phone.ts)
      return void this.joinHeld?.(); // (back at the top: the late refresh that waited is drawn, home-late-hold.ts)
    }
    this.syncHero();
    this.joinHeld?.();
    // (back at the top the cards that were waiting join, also where the hero never returns to landing: a first visit)
    if (this.waiting && this.waiting.length && this.contentEl.scrollTop <= LANDING_AT) this.joinWaiting();
  }

  // The one place the state follows the real scroll position (scroll listener, first open, end of a redraw).
  syncHero() {
    // (the phone has no landing state: only its pill follows the scroll; a redraw may have moved the page)
    if (this.phoneHero) {
      this.syncPhonePin?.();
      // (the pictures start where the page is: home-phone-parallax.ts)
      return void updatePhoneParallax(this.contentEl, this);
    }
    if (this.holdSmall) return; // (a first visit opens small: pick G)
    const next = getLookHeroState(this.contentEl.scrollTop, this.first ? 'landing' : 'collapsed');
    if (next === (this.first ? 'landing' : 'collapsed')) return;
    this.setHero(next);
  }

  // A redraw is starting: scroll events are ignored until the frame after it, then the state is re-read from the
  // restored scroll position.
  holdHero() {
    const token = (this.heroHold = (this.heroHold || 0) + 1);
    this.heroHeld = true;
    const clear = () => {
      if (this.heroHold !== token) return;
      this.heroHeld = false;
      this.syncHero();
      this.joinHeld?.(); // (a scroll to the top ignored during the redraw must not strand a held refresh)
    };
    if (typeof requestAnimationFrame === 'function') startFrame(this, () => startFrame(this, clear));
    else startTimeout(this, clear, 0);
  }

  setHero(state) {
    this.endOpening?.(); // (a change of state ends the greeting's opening cleanly: home-opening-view.ts)
    this.first = state === 'landing';
    this.root.toggleClass('is-first', this.first);
    if (this.cue) this.cue.setAttr('tabindex', this.first ? '-1' : '0');
    if (this.first) this.joinWaiting();
    this.syncPinnedBar?.(); // (desktop: the pinned find / ask / park bar follows the hero's state, home-pinned-bar.ts)
  }

  // Typing or a parked thought asks for the page below the hero: it collapses (the page stays where it is). The
  // phone has no landing: its feed is always drawn, so there is nothing to reveal.
  reveal() {
    if (!this.first) return;
    this.setHero('collapsed');
  }

  // Back at the landing (the scroll listener calls it near the top): the page is not moved. Not on the phone.
  collapse() {
    if (this.first || this.phoneHero) return;
    this.setHero('landing');
  }

  // The cue: collapse if needed, then scroll to the feed under the held hero.
  scrollToFeed() {
    this.reveal();
    const top = this.rest ? this.rest.offsetTop : 0;
    this.contentEl.scrollTo({ top, behavior: getScrollBehavior(this) });
  }

  // The hero's scale from the page width, and the static end state (phone, or no scroll timelines).
  // The page's side gutter at this width. draw() sets it before the feed is drawn (home-draw.ts): set only after, the
  // feed was placed at one width and placed and fitted again 30 px narrower on every open. placeLook asks again once
  // the rows are in (home-look-rows.ts): the scrollbar they bring narrows the page. Written only when it changed.
  fitPageGutter() {
    const style = this.root.style,
      gutter = getPageGutter(this.root.clientWidth) + 'px';
    if (style.getPropertyValue && style.getPropertyValue('--wh-page-gutter') === gutter) return;
    style.setProperty('--wh-page-gutter', gutter);
  }

  fitHero() {
    const sizes = getLookHeroSizes(getPageInner(this.root.clientWidth)),
      hasTimeline = !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()')),
      isStatic = isLookHeroStatic(this.root.clientWidth, hasTimeline);
    this.root.style.setProperty('--wh-hero-zoom', String(sizes.zoom));
    this.fitPageGutter();
    this.root.style.setProperty('--wh-hero-clock', LOOK_HERO_CLOCK_SIZE + 'px');
    // (the scroll cue stands at 88 % of the window)
    this.root.style.setProperty('--wh-hero-vh', this.contentEl.clientHeight + 'px');
    this.root.toggleClass('is-static', isStatic);
    if (this.phoneHero)
      this.fitPhoneHero(); // (the phone pill is read again; the desktop hero scale does not apply)
    else if (isStatic) this.reveal();
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeHero };
