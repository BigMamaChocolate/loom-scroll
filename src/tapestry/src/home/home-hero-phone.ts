// caps: none
// Tapestry (view): Home, the phone hero (a phone, or a Home pane under 900 px): date, time and greeting drawn on the
// ground, and the search pill that stays at the top once the page is scrolled to it (position: sticky, in the css).
// Nothing here is scroll-linked: the scroll listener only toggles `is-caught` on the pill's wrapper, and the css plays
// the one small squash when it catches.
import type { HomeHeroPhoneState } from './home-view-state';
const {
  getBottomCover,
  getPhoneIsCaught,
  getPhoneTypeScroll,
  getPhoneGreeting,
  LANDING_AT,
  PHONE_PIN
} = require('./home-hero-state.ts');
const { drawGreetingWord } = require('./home-greeting-word.ts');
const { getGreetingRoll } = require('./home-roll-plan.ts');
const { makeRoller } = require('./home-roll-view.ts');
const { scrollToTop } = require('./home-scroll-top-view.ts');
const { startTimeout, startFrame } = require('../pieces/owned-timers.ts');
const { isReducedMotion, isPhoneDevice } = require('./home-constants.ts');

/** How a page scroll moves: at once under reduced motion (the system's, Obsidian's or the page's), else smoothly.
 *  @param view a Home view (its root may carry the page's own reduced-motion class) */
const getScrollBehavior = (view: any): 'instant' | 'smooth' =>
  isReducedMotion() || !!(view && view.root && view.root.hasClass && view.root.hasClass('wh-l2-still'))
    ? 'instant'
    : 'smooth';

/** The most a picture drifts to each side, as a share of its card (the css scale leaves 7.5 % each side). */
const PARALLAX_REACH = 0.06;
const HALF = 0.5;
const BOTH_WAYS = 2;

/** @param cardTop the card's top edge from the screen's top (px) @param cardHeight its height (px)
 *  @param viewHeight the screen's height (px) @returns {number} the picture's offset (px): +reach as the card enters
 *  at the foot, -reach as it leaves at the top, 0 when the card's middle is at the screen's middle. */
function getParallaxShift(cardTop: number, cardHeight: number, viewHeight: number): number {
  if (!(cardHeight > 0) || !(viewHeight > 0)) return 0;
  const progress = (viewHeight - cardTop) / (viewHeight + cardHeight), // 0 entering at the foot, 1 leaving at the top
    clamped = Math.min(1, Math.max(0, progress));
  return (HALF - clamped) * BOTH_WAYS * PARALLAX_REACH * cardHeight;
}

/** The pictures that move (a liked video's player is an iframe: it stays). */
const PICTURES = '.wh-ph-feed .wh-ph-part :is(.wh-pic-img, img.wh-ph-media-pic)';

/** The views whose parallax frame is on its way (each view has its own, so one view closing frees only itself). */
const waitingOwners = new WeakSet<object>();

/** @param scroller the page's scroll container (Home's content element)
 *  @param owner the Home view (the frame stops when it closes)
 *  Moves the pictures of the cards on screen, once per frame however many scroll events came. */
function updatePhoneParallax(scroller: HTMLElement, owner: object): void {
  if (waitingOwners.has(owner) || isReducedMotion()) return;
  waitingOwners.add(owner);
  startFrame(owner, () => {
    waitingOwners.delete(owner);
    const viewHeight = scroller.clientHeight || window.innerHeight,
      viewTop = scroller.getBoundingClientRect().top;
    scroller.querySelectorAll(PICTURES).forEach((pic: HTMLElement) => {
      const box = pic.parentElement?.getBoundingClientRect();
      if (!box) return;
      const top = box.top - viewTop;
      if (top > viewHeight || top + box.height < 0) return; // off screen: left where it was
      pic.style.setProperty('--wh-ph-par', getParallaxShift(top, box.height, viewHeight).toFixed(1) + 'px');
    });
  });
}

/** The linked OO's pulse when the caret arrives at the top: how long `is-pulse` stays (the css plays 400 ms). */
const PULSE_MS = 500;

interface WorkHomeHeroPhone extends HomeHeroPhoneState {}
class WorkHomeHeroPhone {
  // Phone layout only: everything the phone hero does sits behind this. The view's answer (a phone, or a Home pane
  // under 900 px: home-phone-layout-view.ts); before the view has asked, the device's.
  isPhoneHero() {
    return this.isPhoneLayout === undefined ? isPhoneDevice() : !!this.isPhoneLayout;
  }

  // A scroll on the phone: the pill catches or lets go; back at the top, the cards that were waiting join the feed.
  onPhoneScroll() {
    this.syncPhonePin();
    updatePhoneParallax(this.contentEl, this); // (the pictures drift inside their cards: home-phone-parallax.ts)
    if (this.waiting && this.waiting.length && this.contentEl.scrollTop <= LANDING_AT) this.joinWaiting();
  }

  // One class switch for the pill (the css squashes it once on catching, and shows the caret).
  syncPhonePin() {
    const pill = this.phonePill;
    if (!pill) return;
    const isCaught = getPhoneIsCaught({
      scrollTop: this.contentEl.scrollTop,
      pillTop: this.getPhonePillTop(),
      stickTop: PHONE_PIN.stickTop
    });
    pill.toggleClass('is-caught', isCaught);
    this.phoneDock?.toggleClass('is-caught', isCaught); // (the back-to-top button at the screen's foot)
    this.tagFilterCaught?.(isCaught); // (the filter icon in the pill)
    if (this.phoneUp) this.phoneUp.setAttr('tabindex', isCaught ? '0' : '-1');
  }

  // Where the pill's wrapper naturally sits in the scroll content: right under the hero text (a sticky element's own
  // box moves while it is caught, the hero's does not).
  getPhonePillTop() {
    const hero = this.phoneHero;
    if (!hero) return 0;
    return hero.getBoundingClientRect().bottom - this.contentEl.getBoundingClientRect().top + this.contentEl.scrollTop;
  }

  // The caret on the pill: back to the top, always all the way (driven by hand: home-scroll-top-view.ts), then the
  // linked OO in GOOD pulses once.
  scrollPhoneToTop() {
    scrollToTop(this.contentEl, { isStill: this.isPhoneStill(), onArrive: () => this.playPhonePulse(), owner: this });
  }

  // Reduced motion, by the system, by Obsidian's own setting (the root class) or by the page.
  isPhoneStill() {
    return isReducedMotion() || !!(this.root && this.root.hasClass('wh-l2-still'));
  }

  // The OO in GOOD gives one small pulse (transform only: the css draws a copy of it over the real one, so the letters
  // beside it never move).
  playPhonePulse() {
    const pair = this.greetEl && this.greetEl.querySelector ? this.greetEl.querySelector('.wh-wm-oo') : null;
    if (!pair || this.isPhoneStill()) return;
    pair.setAttr('data-oo', pair.textContent);
    pair.removeClass('is-pulse');
    void pair.offsetWidth; // (a pulse still playing starts again)
    pair.addClass('is-pulse');
    startTimeout(this, () => pair.removeClass('is-pulse'), PULSE_MS);
  }

  // The clock, the AM/PM and the date line. A changed digit rolls, the date rolls when it changes (midnight); the first
  // draw, and still motion, set the text with no roll (the opening owns the arrival).
  drawPhoneTime(clock) {
    const isFirst = this.clockText === undefined || this.isPhoneStill();
    const roller = makeRoller(this);
    if (this.clockText !== clock.time || !this.hourEl.textContent)
      roller.drawClockCells(this.hourEl, clock.time, isFirst ? null : this.clockText);
    roller.rollLine(this.dayEl, clock.dayLine, isFirst ? null : this.dayText);
    this.minEl.setText(clock.period);
    this.clockText = clock.time;
    this.dayText = clock.dayLine;
  }

  // Typing: the page scrolls so the pill is at its sticky place and the results drop under it. A pill that is already
  // caught stays where it is.
  scrollFieldToTop() {
    const top = getPhoneTypeScroll(this.getPhonePillTop(), PHONE_PIN.stickTop);
    if (this.contentEl.scrollTop < top - 1) this.contentEl.scrollTo({ top, behavior: getScrollBehavior(this) });
  }

  // Tapping the field: the pill goes to the top (the keyboard is coming).
  onFieldFocus() {
    this.scrollFieldToTop();
  }

  // Px from where the results start (once the pill is caught) down to the keyboard's top.
  getPhoneRoom() {
    const view = window.visualViewport,
      bottom = view ? view.offsetTop + view.height : window.innerHeight,
      top = this.contentEl.getBoundingClientRect().top + PHONE_PIN.resultsTop;
    return bottom - top;
  }

  // The keyboard comes and goes: the results re-fit above it. Bound once.
  bindPhoneHero() {
    if (this.phoneBound) return;
    this.phoneBound = true;
    if (window.visualViewport)
      this.registerDomEvent(window.visualViewport, 'resize', () => {
        if (this.box.drop && this.box.drop.kind === 'find') this.drawDrop();
      });
  }

  // What covers the scroll area's foot: Obsidian's bottom bar or the safe area, read now (the bar shows and hides).
  readBottomCover() {
    const navbar = document.querySelector('.mobile-navbar'),
      isBarShown = !!navbar && navbar.getBoundingClientRect().height > 0;
    if (!this.safeProbe) {
      this.safeProbe = document.createElement('div');
      this.safeProbe.className = 'wh-ph-safe';
      this.safeProbe.setAttribute('aria-hidden', 'true');
      Object.assign(this.safeProbe.style, {
        position: 'fixed',
        visibility: 'hidden',
        paddingBottom: 'env(safe-area-inset-bottom)'
      });
      document.body.appendChild(this.safeProbe);
    }
    return getBottomCover({
      contentBottom: this.contentEl.getBoundingClientRect().bottom,
      barTop: isBarShown ? navbar.getBoundingClientRect().top : null,
      safe: parseFloat(getComputedStyle(this.safeProbe).paddingBottom) || 0
    });
  }

  // The page was resized: the pill is read again (the hero's height can change with the font and the width).
  fitPhoneHero() {
    if (!this.phoneHero) return;
    this.bindPhoneHero();
    this.syncPhonePin();
    this.fitPhoneTop(); // (the bar at the foot can show or hide)
  }

  // The greeting on two lines: div.wh-ph-greet > span.wh-ph-word1 + span.wh-ph-word2 (block). When the first word is
  // GOOD its G and D sit in slots around the OO, which is ONE text node (the font links the two O's). Only a changed
  // greeting is drawn again.
  drawPhoneGreeting(greeting) {
    const mode = getGreetingRoll(this.greetKey === undefined ? null : this.greetKey, greeting);
    if (mode === 'none') return;
    const words = getPhoneGreeting(greeting),
      greet = this.greetEl;
    if (mode === 'word2' && this.greetWord2) {
      // (the day part changed: GOOD and its linked OO are left alone, the second word rolls to the new one)
      makeRoller(this).rollLine(
        this.greetWord2,
        words.word2,
        this.isPhoneStill() ? null : getPhoneGreeting(this.greetKey).word2
      );
      greet.setAttr('aria-label', words.label);
      this.greetKey = greeting;
      return;
    }
    this.greetKey = greeting;
    greet.empty();
    greet.setAttr('aria-label', words.label);
    this.greetFirst = words.word1; // (the opening reads it: home-opening-view.ts)
    if (words.isGood)
      drawGreetingWord(greet, {
        cls: 'wh-ph-word1',
        parts: words.parts,
        marks: ['L', 'M'],
        attr: { 'aria-hidden': 'true' }
      });
    else greet.createSpan({ cls: 'wh-wm-word wh-ph-word1', attr: { 'aria-hidden': 'true' } }).setText(words.word1);
    this.greetWord2 = greet.createSpan({
      cls: 'wh-wm-word2 wh-ph-word2',
      attr: { 'aria-hidden': 'true' },
      text: words.word2
    });
  }
}

if (typeof module !== 'undefined')
  module.exports = { WorkHomeHeroPhone, getScrollBehavior, getParallaxShift, updatePhoneParallax };
