// caps: none
// Tapestry (view): Home: drawing the page, refreshing it when the channels change and the hero.
const { LANDING_AT } = require('./home-hero-state.ts');
const { getScrollBehavior } = require('./home-hero-phone.ts');
const { getBoxPlaceholder } = require('./home-ask-off.ts');
const { applyHomeFeed, getHomeOrderFeed } = require('../../../shuttle/src/home/feed-order.ts');
const { HOME_ROW_NAMES_LOOK } = require('../../../shuttle/src/home/rows.ts');
const { getHeroFrameSvg, getHeroCornerSvg } = require('./home-hero-art.ts');
const { drawSvgInto } = require('../art/svg-nodes.ts');
const { syncHeroDrop } = require('./home-hero-marks.ts');

class WorkHomeDraw {
  [member: string]: any;

  // ---------- drawing ----------
  draw() {
    this.fitPageGutter?.(); // (the feed's width is final before its first placing: home-hero.ts)
    const page = this.root.createDiv({ cls: 'wh-page' });
    this.drawHero(page);
    this.drawPinnedBar(page); // (desktop: the field stays at the top once the hero's own has scrolled away)
    const rest = page.createDiv({ cls: 'wh-rest' });
    this.rest = rest;
    this.feedEl = rest.createDiv({ cls: 'wh-feed' }); // (no aria-label: Obsidian shows it as a black hover tooltip)
    // (a feed kept across Back takes the place of the one drawFeed would build: home-keep-feed.ts)
    if (!this.keepFeedPlace?.()) this.drawFeed(); // the zones (a fixed first set) and the shelf are drawn inside it
    this.drawEnd(rest);
    if (this.isPhoneHero()) this.drawPhoneTop?.(page); // (the phone's back-to-top button: last in the page)
    if (!this.isPhoneHero()) this.drawDeskTopButton?.(this.root); // (desktop: home-desktop-top-button.ts)
    this.syncBox();
  }

  // Home reads only through Loom's channels (plugin.home). When this tab comes back to the front the day check
  // runs and the channels refresh; what changed arrives in onFeedChange / onTopChange. Note edits reach them the same
  // way, a couple of seconds after the edit.
  async refresh() {
    if (!this.rest || this.plugin.useMock) return;
    await this.plugin.home.touch();
  }

  // The feed channel changed: cards whose notes changed are redrawn in place, cards that are gone fold away, and new
  // cards wait until
  // the page is back at the top (the order on screen never changes while it is being read).
  onFeedChange(change) {
    if (!this.rest || this.isFeedChangeHeld(change)) return;
    const payload = this.plugin.getHomeNow();
    if (this.first) {
      // still on the hero-first screen: nobody is reading the feed, so it can simply be redrawn
      this.data = payload;
      this.waiting = [];
      this.pending = null;
      this.drawFeedSoon(); // (one draw for everything that arrives in this tick)
      this.drawWaiting();
      return;
    }
    const cards = applyHomeFeed(
      (payload.feed || []).filter((feedItem) => !this.hidden.has(feedItem.id)),
      this.plugin.settings.feed,
      getHomeOrderFeed
    );
    const byId = new Map(cards.map((card) => [card.id, card]));
    this.pending = payload;
    this.waiting = this.waiting
      .filter((waitingItem) => byId.has(waitingItem.id))
      .map((waitingItem) => byId.get(waitingItem.id));
    for (const addedItem of change.added)
      if (byId.has(addedItem.id) && !this.waiting.some((waitingItem) => waitingItem.id === addedItem.id))
        this.waiting.push(byId.get(addedItem.id));
    const hold = new Set(this.waiting.map((waitingItem) => waitingItem.id));
    this.data = Object.assign({}, payload, { feed: (payload.feed || []).filter((feedItem) => !hold.has(feedItem.id)) });
    for (const updatedItem of change.updated) if (byId.has(updatedItem.id)) this.refreshCard(byId.get(updatedItem.id));
    this.phoneFoldTogether(change.removed.filter((identifier) => !this.hidden.has(identifier)));
    this.drawWaiting();
  }

  // Whether a feed change waits: the opening is playing, or the reader is scrolled and the start is not done yet.
  isFeedChangeHeld(change) {
    return this.holdFeedChange(change) || !!this.holdLateChange?.();
  }

  // While the opening plays nothing is drawn (no line, no new card): the change is kept and endOpening replays it.
  holdFeedChange(change) {
    if (!this.isOpeningPlaying?.()) return false;
    (this.heldFeedChanges = this.heldFeedChanges || []).push(change);
    return true;
  }

  // The zones or the shelf changed: the zones and the shelf are slots of the rows, so the rows are drawn again.
  onTopChange() {
    // (late data waits while the reader is scrolled: home-late-hold.ts)
    if (!this.rest || this.holdLateChange?.()) return;
    this.data = Object.assign({}, this.plugin.getHomeNow(), { feed: this.data.feed });
    if (this.first)
      this.drawFeedSoon(); // (the landing screen: one draw for the feed change and this one)
    else this.drawFeed();
  }

  // A card whose note no longer offers it: its slot closes up when the rows are drawn again.
  foldCard(identifier) {
    if (!this.data) return; // (a closed view: its lists went to the plugin with onClose)
    this.shown = this.shown.filter((shownItem) => shownItem.id !== identifier);
    this.cardEls.delete(identifier);
    this.data.feed = (this.data.feed || []).filter((feedItem) => feedItem.id !== identifier);
    // (off the landing screen it draws at once: the put-away slide-up measures before and after this draw)
    if (this.first) this.drawFeedSoon();
    else this.drawFeed();
  }

  // The quiet line above the feed while new cards are waiting (no number).
  drawWaiting() {
    if (this.waitEl) {
      this.waitEl.remove();
      this.waitEl = null;
    }
    if (!this.waiting.length || !this.rest) return;
    // Phone: at the top there is nothing to scroll back to, so the waiting cards join and no line is drawn.
    if (this.isPhoneHero() && this.contentEl.scrollTop <= LANDING_AT && !this.isOpeningPlaying?.()) {
      this.joinWaiting();
      return;
    }
    this.waitEl = this.rest.createEl('button', {
      cls: 'wh-waiting',
      text: 'New cards are waiting at the top',
      attr: { type: 'button' }
    });
    this.rest.insertBefore(this.waitEl, this.feedEl);
    this.registerDomEvent(this.waitEl, 'click', () =>
      this.contentEl.scrollTo({ top: 0, behavior: getScrollBehavior(this) })
    );
  }

  // The Look 2 hero row (the Motion board's rowStart). Children in this order: head, picture window, rust panel, clock
  // disc, corner lines, vignette, cue (the greeting is inside the panel); the css places them in the board's numbers.
  drawHero(page) {
    if (this.isPhoneHero()) {
      this.drawPhoneHero(page);
      return;
    }
    const row = page.createEl('section', { cls: 'wh-hero-row wh-l2-row' });
    const pin = row.createDiv({ cls: 'wh-hero-pin' });
    const [name, why] = HOME_ROW_NAMES_LOOK.start;
    this.heroHead = pin.createDiv({ cls: 'wh-l2-head wh-hero-head' });
    // Start card unfinished = a first visit: no title or rule; the Scroll cue shows on the landing.
    const isStartOpen = !!this.plugin.startCard?.getCard();
    if (!isStartOpen) this.heroHead.createDiv({ cls: 'wh-l2-rl', text: name });
    if (why) this.heroHead.createDiv({ cls: 'wh-l2-rsub', text: why });
    if (!isStartOpen) this.heroHead.createDiv({ cls: 'wh-l2-rule' });

    const win = pin.createDiv({ cls: 'wh-hero-win' });
    win.addClass('wh-no-own-img'); // (markHeroPicture takes the class off once an own picture is in)
    this.artLayer = win.createDiv({ cls: 'wh-art-layer' });
    this.drawHeroArtButton?.(win); // (the hero picture's ⚙: the same edit layer as a card's, home-card-art.ts)

    const panel = pin.createDiv({ cls: 'wh-hero-panel' });
    panel.createDiv({ cls: 'wh-hero-grow' });
    this.dropEl = panel.createDiv({ cls: 'wh-drop is-empty' });
    this.dropIn = this.dropEl.createDiv({ cls: 'wh-drop-in' });
    this.drawLiveRegion(this.dropEl);
    // the greeting sits in the panel's own column, just above the search box: the two are one piece, so they keep their
    // gap at every frame of the shrink (no separate offset to drift from the panel's height)
    this.greetEl = panel.createDiv({ cls: 'wh-greet' });
    this.drawHeroBox(panel);
    this.registerParkedDismiss();

    const disc = pin.createDiv({ cls: 'wh-hero-disc' });
    drawSvgInto(disc.createDiv({ cls: 'wh-hero-frame', attr: { 'aria-hidden': 'true' } }), getHeroFrameSvg());
    const clock = disc.createDiv({ cls: 'wh-hero-clock' });
    this.hourEl = clock.createDiv({ cls: 'wh-hero-time' });
    this.minEl = clock.createDiv({ cls: 'wh-hero-period' });
    this.dayEl = clock.createDiv({ cls: 'wh-hero-dayline' });
    this.tick();

    drawSvgInto(pin.createDiv({ cls: 'wh-hero-corner', attr: { 'aria-hidden': 'true' } }), getHeroCornerSvg());
    pin.createDiv({ cls: 'wh-hero-vig', attr: { 'aria-hidden': 'true' } });
    this.cue = pin.createEl('button', {
      cls: isStartOpen ? 'wh-cue wh-cue-first' : 'wh-cue',
      attr: { type: 'button', 'aria-label': 'Show the rest of Home' }
    });
    const cueIn = this.cue.createDiv({ cls: 'wh-cue-in' });
    cueIn.createDiv({ cls: 'wh-cue-k', text: 'Scroll' });
    cueIn.createDiv({ cls: 'wh-cue-line' }).createSpan({ cls: 'wh-cue-dot' });
    this.registerDomEvent(this.cue, 'click', () => this.scrollToFeed());
    syncHeroDrop(this.root); // (a redrawn hero starts with its drop empty: the root's marks follow)
  }

  // The phone hero (the phone layout), type on the ground: the hero section holds the date, the time and the greeting.
  // The search pill follows in its own wrapper, a direct child of the page (so position: sticky holds for the whole
  // page); the field, the filter icon and the results (dropEl) are inside it.
  drawPhoneHero(page) {
    const hero = page.createEl('section', { cls: 'wh-ph-hero' });
    const clock = hero.createDiv({ cls: 'wh-ph-time' });
    this.dayEl = clock.createDiv({ cls: 'wh-ph-d' });
    const row = clock.createDiv({ cls: 'wh-ph-clockrow' });
    this.hourEl = row.createDiv({ cls: 'wh-ph-t' });
    this.minEl = row.createDiv({ cls: 'wh-ph-period' });
    this.greetEl = hero.createDiv({ cls: 'wh-ph-greet' });
    this.phoneHero = hero;
    const wrap = page.createDiv({ cls: 'wh-ph-pillwrap' });
    this.phonePill = wrap;
    this.drawHeroBox(wrap);
    this.registerParkedDismiss();
    this.registerDomEvent(this.input, 'focus', () => this.onFieldFocus());
    // the filter icon on the caught pill (it pops in when the pill catches) and its list: home-tag-filter-view.ts. The
    // back-to-top caret moved to the screen's bottom right: home-phone-top-button.ts
    this.tagFilterDraw?.(wrap);
    this.dropEl = wrap.createDiv({ cls: 'wh-drop is-empty' });
    this.dropIn = this.dropEl.createDiv({ cls: 'wh-drop-in' });
    this.drawLiveRegion(this.dropEl);
    this.tick();
    syncHeroDrop(this.root); // (no hero panel on the phone: the desktop's marks are cleared)
  }

  // The one live region (not visible, always there): it says "Parked." and the looking line (home-drop.ts setLive).
  drawLiveRegion(parent) {
    this.liveEl = parent.createDiv({
      cls: 'wh-sr',
      attr: { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' }
    });
  }

  // the search box: type to find a note, ask your notes, or park a thought
  // (isPinned: the desktop pinned bar's second field, home-pinned-bar.ts: same handlers and text, not `this.input`)
  drawHeroBox(banner, isPinned = false) {
    const box = banner.createDiv({ cls: isPinned ? 'wh-pinbar-pill' : 'wh-hero-box' });
    const inputId = isPinned ? 'wh-box-input-pinned' : 'wh-box-input';
    box.createEl('label', {
      cls: 'wh-sr',
      text: this.plugin.boxWords.label,
      attr: { for: inputId }
    });
    const input = box.createEl('input', {
      cls: 'wh-input',
      attr: {
        id: inputId,
        type: 'text',
        autocomplete: 'off',
        spellcheck: 'false',
        placeholder: getBoxPlaceholder('find', this.plugin.boxWords)
      }
    });
    this.registerDomEvent(input, 'input', () => {
      this.box.setTyped(input.value);
      if (this.box.text.trim()) this.reveal();
      this.onType();
    });
    this.registerDomEvent(input, 'keydown', (event) => this.onKey(event));
    // the clear "×": shown only while there is text (box.has-text, set in syncBox); a tap clears and keeps the field
    const clearButton = box.createEl('button', {
      cls: 'wh-box-clear',
      text: '×',
      attr: { type: 'button', 'aria-label': 'Clear' }
    });
    this.registerDomEvent(clearButton, 'mousedown', (event) => event.preventDefault()); // (the field keeps focus)
    this.registerDomEvent(clearButton, 'click', () => {
      this.clear();
      input.focus();
    });
    if (!isPinned) this.input = input;
    return input;
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeDraw };
