// caps: none
// Tapestry (view): Home: the opening (once per app launch), on the phone and the desktop. playOpening marks the Home
// root; the css (home-opening.css) plays the greeting (LOOM in its place, the L rolls to G and the M to D, then the
// second word rises) and, on the phone, the date, the time, the search bar and the cards, from one timing table
// (home-opening.ts) set on the root as css variables. There is no big centred logo and no move. Nothing is
// scroll-linked; a timer takes the class off again, and a change of hero state ends it.
import type { HomeFreedPartState } from './home-view-state';
const { isReducedMotion } = require('./home-constants.ts');
const {
  ENTRY_PX,
  getOpeningKind,
  getOpeningVars,
  getOpeningEndMs,
  getCascadeOrder,
  hasOpeningPlayed,
  markOpeningPlayed
} = require('./home-opening.ts');
const { measureWordmark } = require('./home-opening-measure.ts');
const { startTimeout } = require('../pieces/owned-timers.ts');

/** The opening waits at most this long (ms) for the fonts, so LOOM is drawn in the display face. */
const FONT_WAIT_MS = 800;
/** The opening waits at most this long (ms) for the pane to be on screen, looking every SHOWN_POLL_MS. */
const SHOWN_WAIT_MS = 10000;
const SHOWN_POLL_MS = 100;
const HEAD_SELECTOR = '.wh-l2-row:not(.wh-hero-row) > .wh-l2-head';
const CARD_SELECTOR = '.wh-l2-row:not(.wh-hero-row) > .wh-l2-stage > .wh-l2-part';

/** @returns {object} the held feed changes as one change: each card once (the last version), each removed id once */
function mergeFeedChanges(changes: any[]) {
  const getEach = (lists: any[][]) => [...new Map(lists.flat().map((item: any) => [item.id, item])).values()];
  return {
    added: getEach(changes.map((change) => change.added || [])),
    updated: getEach(changes.map((change) => change.updated || [])),
    removed: [...new Set(changes.flatMap((change) => change.removed || []))]
  };
}

interface HomeOpening extends HomeFreedPartState {}
class HomeOpening {
  /** @param isForced play again even if it played in this launch (a way to look at it) @returns {Promise<string>}
   * which opening ran: 'inplace', 'rise' or 'none' (already played, or reduced motion) */
  async playOpening(isForced = false) {
    const root = this.root;
    if (!root || !this.greetEl) return 'none';
    const kind = getOpeningKind({
      hasPlayed: !isForced && hasOpeningPlayed(),
      isStill: isReducedMotion() || root.hasClass('wh-l2-still'),
      firstWord: this.greetFirst || ''
    });
    if (kind === 'none') return kind;
    this.endOpening();
    markOpeningPlayed();
    const token = (this.openingToken = (this.openingToken || 0) + 1);
    // marked and held at once, so nothing shows early while the fonts load and the word is measured
    this.setOpeningVars(root, { ...getOpeningVars(kind, this.isPhoneHero()), '--wh-wm-play': 'paused' });
    root.addClass('is-opening', 'is-opening-' + kind);
    if (kind === 'inplace') root.addClass('is-opening-wordmark');
    await this.waitForOpeningFonts();
    await this.waitForOpeningShown(token);
    if (token !== this.openingToken || !this.root) return 'none';
    this.startOpening(kind);
    return kind;
  }

  /** @returns {Promise} resolves when the pane is laid out and on screen (a Home restored in a hidden tab at launch
   * would otherwise play, and spend the once-per-launch flag, unseen), or after SHOWN_WAIT_MS, or when it was ended */
  async waitForOpeningShown(token: number) {
    for (let waited = 0; waited < SHOWN_WAIT_MS; waited += SHOWN_POLL_MS) {
      const isShown = this.contentEl && this.contentEl.offsetWidth > 0 && !(document.hidden === true);
      if (isShown || token !== this.openingToken) return;
      await new Promise((done) => startTimeout(this, () => done(undefined), SHOWN_POLL_MS));
    }
  }

  /** The page is measured and the vars set: the css is released and a timer will take the class off. */
  startOpening(kind: string) {
    const isPhone = this.isPhoneHero(),
      measured = this.measureFor(kind),
      cards = isPhone ? this.markCascade() : 0;
    this.setOpeningVars(this.root, { ...measured, '--wh-wm-play': 'running' });
    this.openingTimer = startTimeout(this, () => this.endOpening(), getOpeningEndMs(kind, cards, isPhone));
  }

  /** Takes the opening off the page: the class, the variables, the cascade marks, the timer. Safe to call anytime. */
  endOpening() {
    this.openingToken = (this.openingToken || 0) + 1;
    if (this.openingTimer) clearTimeout(this.openingTimer);
    this.openingTimer = null;
    for (const target of this.openingMarked || []) {
      target.removeClass('wh-wm-cascade');
      target.style.removeProperty('--wh-wm-ci');
    }
    this.openingMarked = [];
    const root = this.root;
    if (!root) return;
    root.removeClass('is-opening', 'is-opening-wordmark', 'is-opening-inplace', 'is-opening-rise');
    for (const name of this.openingNames || []) root.style.removeProperty(name);
    this.openingNames = [];
    // the feed changes held while it played are applied now, in order
    const held = this.heldFeedChanges || [];
    this.heldFeedChanges = [];
    if (held.length) this.onFeedChange(mergeFeedChanges(held)); // (one change, so one draw)
  }

  /** @returns {boolean} the opening is marked on the page (so a feed change waits until it ends) */
  isOpeningPlaying() {
    return !!this.root && this.root.hasClass('is-opening');
  }

  /** Sets css variables on the root and remembers their names, so endOpening can take them off. */
  setOpeningVars(root: any, vars: Record<string, string>) {
    const names = new Set<string>(this.openingNames || []);
    for (const [name, value] of Object.entries(vars)) {
      root.style.setProperty(name, value);
      names.add(name);
    }
    this.openingNames = [...names];
  }

  /** @returns {Promise} resolves when the greeting's font is loaded (so LOOM is measured and drawn in it), or after
   * FONT_WAIT_MS at the latest */
  waitForOpeningFonts() {
    if (typeof document === 'undefined' || !document.fonts || !this.greetEl) return Promise.resolve();
    const face = getComputedStyle(this.greetEl).font,
      loaded = document.fonts.load(face, 'GOODgood').then(() => document.fonts.ready);
    return Promise.race([loaded, new Promise((done) => startTimeout(this, () => done(undefined), FONT_WAIT_MS))]);
  }

  /** @returns the measured css variables for an opening: in place with the slot widths, else none */
  measureFor(kind: string) {
    if (kind !== 'inplace') return {};
    const found = measureWordmark(this.greetEl);
    return found ? this.getSlotVars(found) : {};
  }

  /** @returns where the L ends and the OO ends, in the word's own px (a zoomed hero shows each as `zoom` screen px) */
  getSlotVars(found: any) {
    return {
      '--wh-wm-a-w': found.slotAWidth / found.scale + 'px',
      '--wh-wm-o-w': found.pairWidth / found.scale + 'px'
    };
  }

  /** Phone: the cards in view on arrival (fully entered) get the time-based rise, numbered top card first; a row label
   * rises with its row's first card. @returns {number} how many cards cascade */
  markCascade() {
    const parts: any[] = Array.from(this.root.querySelectorAll(CARD_SELECTOR)),
      edge = this.contentEl.getBoundingClientRect().bottom - this.readBottomCover() - ENTRY_PX,
      tops = parts.map((part) => part.getBoundingClientRect().top),
      order = getCascadeOrder({ tops, edge }),
      cascading = parts.map((part, index) => ({ part, place: order[index] })).filter((card) => card.place >= 0),
      seenRows = new Set();
    this.openingMarked = [];
    cascading.sort((first, second) => first.place - second.place);
    for (const card of cascading) {
      this.markCascadeTarget(card.part, card.place);
      const row = card.part.closest('.wh-l2-row'),
        head = row && !seenRows.has(row) ? row.querySelector(':scope > .wh-l2-head') : null;
      seenRows.add(row);
      if (head) this.markCascadeTarget(head, card.place);
    }
    // (a label of a row below the fold waits too, so none shows alone: it comes in after the last card)
    for (const head of Array.from<any>(this.root.querySelectorAll(HEAD_SELECTOR)))
      if (!this.openingMarked.includes(head)) this.markCascadeTarget(head, cascading.length);
    return cascading.length;
  }

  markCascadeTarget(target: any, place: number) {
    target.addClass('wh-wm-cascade');
    target.style.setProperty('--wh-wm-ci', String(place));
    this.openingMarked.push(target);
  }
}

if (typeof module !== 'undefined') module.exports = { HomeOpening };
