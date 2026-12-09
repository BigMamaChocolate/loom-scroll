// caps: none
/* eslint-disable local/function-verb-name --
   every method of this mixin starts with `phone`, so no name collides with another slice of the Home view. */
// Tapestry (view): Home, a phone card closes up. On Done, Later or Never (and Keep, Park... on a screenshot) the card
// folds shut before the act's redraw happens: its bottom edge rises to its top (clip-path, the css is
// home-micro-cards.css), Later slides a little right as it folds, Never folds in place, Done first draws a tick on its
// button and Keep on a screenshot first tucks the thumbnail into the card. phoneCloseStart(card, act) starts it and
// returns { done, cancel } (or null when there is nothing to play: not a phone, reduced motion, an act that closes
// nothing, no card on the page): the caller runs the act at once, awaits `done`, and then does what it always did;
// when the act fails or does not put the card away, `cancel` brings the card back. Timers are kept, so a view that
// closes mid-fold leaves none behind (phoneMicroStop). Phone only.
// Tested in Node: tapestry/test/home/home-card-close.test.js.
const { getCloseKind, FOLD_MS, TICK_MS, TUCK_MS } = require('./home-close-kind.ts');

const PART = '.wh-l2-part';
const CLOSING = 'wh-ph-closing';
const SVG_NS = 'http://www.w3.org/2000/svg';
const TICK_PATH = 'M5.5 12.5 L10 17 L18.5 7.5';
const LEAD_MS: Record<string, number> = { tick: TICK_MS, tuck: TUCK_MS, '': 0 };

/** The feed waits for a closing card at most this long. */
const HOLD_MAX_MS = 8000;
/** How a zone card's button (by its label) closes the card; any other label folds plainly. */
const SLOT_KIND: Record<string, 'later' | 'never'> = { later: 'later', never: 'never' };

type Closing = { done: Promise<void>; cancel: () => void; stop: () => void; until: number };
type Kind = { kind: string; lead: string };

/** The tick, as an svg with one path (drawn by stroke-dashoffset: pathLength is 1). */
function makeTick(): any {
  const svg = document.createElementNS(SVG_NS, 'svg'),
    path = document.createElementNS(SVG_NS, 'path');
  svg.setAttribute('class', 'wh-ph-tick');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', TICK_PATH);
  path.setAttribute('pathLength', '1');
  svg.appendChild(path);
  return svg;
}

class HomeCardClose {
  [member: string]: any;

  // Whether the phone's small motions play: a phone, and not under reduced motion (the system's, Obsidian's or the
  // page's).
  phoneMotion(): boolean {
    return this.isPhoneHero() && !(this.isPhoneStill && this.isPhoneStill());
  }

  // The card closes up for this act. See the file head.
  phoneCloseStart(card: any, act: any, button?: any): Closing | null {
    if (!this.phoneMotion()) return null;
    const how = getCloseKind(card, act),
      article = this.cardEls && this.cardEls.get(card.id);
    return how && article
      ? this.phoneCloseRun(article.closest && article.closest(PART), article, { ...how, button })
      : null;
  }

  // A zone card (Later, Never or Got it on the meeting, now or since card) has no act of the registry: its button's
  // label says how it closes. `button` is the button (or the "..." list's entry) that was tapped.
  phoneCloseSlot(button: any): Closing | null {
    const part = button && button.closest && button.closest(PART);
    if (!part || !this.phoneMotion()) return null;
    const label = String(button.textContent || '')
      .trim()
      .toLowerCase();
    return this.phoneCloseRun(part, part.querySelector('article'), { kind: SLOT_KIND[label] || 'fold', lead: '' });
  }

  // The lead (tick or tuck), then the fold. The feed is not drawn again while a card closes (phoneDrawHeld), so a
  // change of the data cannot take the card away mid-fold.
  phoneCloseRun(part: any, article: any, how: Kind & { button?: any }): Closing | null {
    if (!part || part.classList.contains(CLOSING)) return null;
    this.phoneMenuClose?.();
    const timers: any[] = [],
      closings = this.phoneClosings || (this.phoneClosings = new Set<Closing>()),
      wait = (run: () => void, delay: number) => timers.push(setTimeout(run, delay)),
      stop = () => {
        for (const timer of timers) clearTimeout(timer);
        timers.length = 0;
      },
      handle: Closing = {
        stop,
        until: Date.now() + HOLD_MAX_MS,
        cancel: () => {
          stop();
          closings.delete(handle);
          this.phoneCloseUndo(part, article);
          this.phoneDrawReplay();
        },
        done: new Promise<void>((resolve) => {
          const fold = () => {
            part.classList.add(CLOSING, 'wh-ph-close-' + how.kind);
            wait(() => {
              closings.delete(handle);
              this.phoneDrawLate = false; // (the act's own redraw follows)
              resolve();
            }, FOLD_MS);
          };
          if (how.lead === 'tick') this.phoneTickDraw(article, how.button);
          if (how.lead === 'tuck') part.classList.add('wh-ph-tuck');
          if (LEAD_MS[how.lead]) wait(fold, LEAD_MS[how.lead]);
          else fold();
        })
      };
    closings.add(handle);
    return handle;
  }

  // Whether a card is closing: the feed waits (for at most 8 s, so nothing can hold it for good).
  phoneDrawHeld(): boolean {
    for (const closing of this.phoneClosings || []) if (closing.until > Date.now()) return true;
    return false;
  }

  // A closing that was cancelled gives the draw that waited its turn.
  phoneDrawReplay() {
    if (!this.phoneDrawLate || this.phoneDrawHeld()) return;
    this.phoneDrawLate = false;
    this.drawFeed();
  }

  // The tick is drawn on the card's solid button, its label fading under it.
  phoneTickDraw(article: any, tapped?: any) {
    const isOwn = tapped && tapped.classList && tapped.classList.contains('wh-btn') && article.contains(tapped),
      // (Done through the "..." list: the tick draws on the "..." button, which is what was used)
      target = isOwn
        ? tapped
        : (tapped && article.querySelector('.wh-ph-more')) || article.querySelector('.wh-ph-main');
    if (!target) return;
    target.classList.add('wh-ph-ticking');
    target.appendChild(makeTick());
  }

  // Everything put back as it was: the card open, the tick gone, the label back.
  phoneCloseUndo(part: any, article: any) {
    part.classList.remove(CLOSING, 'wh-ph-tuck', 'wh-ph-close-done', 'wh-ph-close-later', 'wh-ph-close-never');
    part.classList.remove('wh-ph-close-fold');
    if (!article) return;
    for (const target of Array.from<any>(article.querySelectorAll('.wh-ph-ticking'))) {
      target.classList.remove('wh-ph-ticking');
      for (const tick of Array.from<any>(target.querySelectorAll(':scope > svg.wh-ph-tick'))) tick.remove();
    }
  }

  // The view closes: no timer of any small motion runs after it.
  phoneMicroStop() {
    for (const closing of this.phoneClosings || []) closing.stop();
    this.phoneClosings?.clear();
    this.phoneFlipStop?.();
    this.phoneMenuStop?.();
  }
}

if (typeof module !== 'undefined') module.exports = { HomeCardClose };
