// caps: none
/* eslint-disable local/function-verb-name, no-param-reassign --
   every method of this mixin starts with `tide` so no name collides with another slice of the Home view; a row entry
   (tideSections) is the record of its own row: filling it updates it. */
// Tapestry (view): Home: the tides under today's rows (plan: cards-and-scroll.md, Part 2; scroll-architecture.md).
// One more slice of the Home view (mixed in by home-view.ts). It listens to the channel `tide` (resurfaced notes, cards
// of type `forgotten`) when the host has one (`plugin.home.moreTides`); without it nothing here draws and today's end
// card is as it was. With it today's end card is not drawn (home-look-end.ts): the scroll asks for the first tide by
// itself, once right after placing when today's rows do not fill the screens, and for each next tide the same way (a
// scroll listener on the page: within 2.5 screens of the bottom, one more tide), with no end cards or buttons anywhere
// (user, 2026-11-07, and 2026-11-09 for the first tide). The scroll never ends while the vault has a note to show: the
// mapper deals the notes again once every note has had its turn (D8, user: "I WANT A DOOMSCROLLING, since it's my
// thoughts!"), so fewer cards than asked come back only when no note is left, and only then is there an end card
// (Back to the top only). Under today's rows (drawLookFeed calls tideDraw) each tide is an airy row and a heavy row
// (home-tides-rows.ts), drawn through drawLookPart / drawLookSource like today's slots. On drawFeed() the tides redraw
// from the channel's current list (the mapper is seeded: the same cards come back); a tide that only adds cards under
// the old ones is appended instead (home-tides-append.ts) and rows far from the viewport sleep, empty, until the scroll
// comes near (home-tides-window.ts); every row has its section (tideSections) either way. placeLook calls tidePlace
// on every place and resize: the tide slots get their places, then the between-rows pass (home-tides-page.ts) runs
// over today + tides. A tide's notes are reported once, the first time they are drawn: plugin.home.tidesShown(paths).
// The Runner (design law 67): a tide may be drawn as a Motif of the approved catalog, dealt from today's date; on the
// phone its parts sit in a box (wh-ph-motif) like the horn's. A width change re-lays the Motifs at the new width, or
// redraws the feed when one no longer fits.
// Tested in Node: tapestry/test/home/home-tides.test.js.
const { getTideEnd, getTideRows } = require('./home-tides-rows.ts');
const { getMotifRow } = require('./home-tides-motif.ts');
const { applyRelay, getRelayCards } = require('./home-tides-video-place.ts');
const { canTopicGo, getTopicAsked, getTopicFeed } = require('./home-tides-topic.ts');
const { getTideKeep, getTideRowHeight } = require('./home-tides-keep.ts');
const { getTideChange } = require('./home-tides-append.ts');
const { fitLookChanged } = require('./home-look-refit.ts');
const { getSlotOrder } = require('./home-look-motion.ts');
const { TIDE_SIZE } = require('./home-tides-constants.ts');
const { LOOK_BOARD_W } = require('./home-look-slots.ts');
const { getNextGrow, isCut } = require('./home-tides-fit.ts');
const { getTideArtWithBoards } = require('./home-tides-board-art.ts');
const { getTileArtCards, getTilePool } = require('./home-tides-tiles.ts');
const TODAY_END = "That's everything for now";
const ALL_SHOWN = "You've seen everything that's here";
const FALLBACK_VIEW_H = 900;
const QUIET = new Set(['later', 'never']); // (the quiet links every feed card has: home-cards.ts drawQuietButtons)
const AHEAD_SCREENS = 2.5; // (the next tide is asked for once the bottom is this many screens away)
const LOAD_WAIT_MS = 4000; // (an ask with no answer stops blocking the next one after this long)
const PHONE_SIDES = 56; // (a phone card is the screen width minus 28 px a side)
const DATE_PART = 10; // ('2026-11-07' out of an ISO time)
const MS_PER_MINUTE = 60000;

/** Today's date as the Pattern's seed (local time, so the deal changes at the user's midnight). */
const getToday = (now: Date = new Date()): string =>
  new Date(now.getTime() - now.getTimezoneOffset() * MS_PER_MINUTE).toISOString().slice(0, DATE_PART);

type EndState = { title: string };

class HomeTides {
  [member: string]: any;

  // Whether this host offers tides (the forgotten-notes channel); until it does, Home is as it was.
  tideOn(): boolean {
    const home = this.plugin && this.plugin.home;
    return !!home && typeof home.moreTides === 'function';
  }

  // Read the channel's list (from onOpen before the first draw, and on every change); nothing is drawn here.
  tideRead(channels) {
    if (!this.tideOn() || !channels) return;
    try {
      this.tideList = channels.get('tide') || [];
    } catch (error) {
      console.error('Home: could not read the tides', error);
      this.tideList = [];
    }
  }

  // Listen to the tide channel (from onOpen); returns the unsubscribe functions. What a change draws: getTideChange.
  tideSubscribe(channels): Array<() => void> {
    if (!this.tideOn() || !channels) return [];
    const offs = [
      channels.subscribe('tide', () => {
        const was = this.tideList || [];
        this.tideRead(channels);
        this.tideLoadingAt = 0;
        this.tideLoaderShow?.(false); // (the thread loader: home-thread-loader.ts)
        const change = getTideChange(this, was); // (the list the page already shows draws nothing)
        if (change === 'grow') this.tideAppend();
        else if (change === 'draw') this.drawFeed();
        this.tideCheck(); // (a short tide may not fill the screen: ask again at once)
      })
    ];
    const scroller = this.contentEl;
    if (scroller && typeof scroller.addEventListener === 'function') {
      const onScroll = () => {
        this.tideCheck();
        // (an observed window looks after itself: the observers wake and sleep the rows)
        if (this.tideWindow && !this.tideWindowIsObserved?.()) this.tideWindow();
      };
      scroller.addEventListener('scroll', onScroll, { passive: true });
      offs.push(() => scroller.removeEventListener('scroll', onScroll));
    }
    offs.push(() => this.tideWindowStop?.()); // (the view closes: the observers let go)
    return offs;
  }

  // The infinite scroll: while more can come, ask for the next tide (the first too) when the bottom is near.
  // Returns whether it asked.
  tideCheck(): boolean {
    if (!this.tideOn() || this.tideIsLoading()) return false;
    const scroller = this.contentEl;
    if (!scroller || !scroller.scrollHeight) return false; // (nothing measured yet: nothing to decide)
    if (!canTopicGo(this)) return false;
    const screen = scroller.clientHeight || FALLBACK_VIEW_H,
      left = scroller.scrollHeight - (scroller.scrollTop || 0) - screen;
    if (left > screen * AHEAD_SCREENS) return false;
    this.tideMore();
    return true;
  }

  // The tide cards as they stand: narrowed to the phone's topic first (home-tides-topic.ts), put-away ones left out.
  tideCards(): any[] {
    const hidden = this.hidden || new Set();
    return getTopicFeed(this).cards.filter((card) => !hidden.has(card.id));
  }

  // Whether an ask is out (an ask with no answer stops blocking the next one after LOAD_WAIT_MS).
  tideIsLoading(): boolean {
    return Date.now() - (this.tideLoadingAt || 0) < LOAD_WAIT_MS;
  }

  // Ask the host for one more tide; the channel's change redraws the page with it. An answer with no note in it makes
  // no change, so the page is drawn again to show the last end card.
  tideMore() {
    const count = this.tideCards().length;
    this.tideAsked = Math.max(this.tideAskedCount(), Math.ceil(count / TIDE_SIZE.cards)) + 1;
    this.tideLoadingAt = Date.now();
    if (this.phoneHero) this.tideLoaderShow?.(true); // (the thread loader: phone only)
    Promise.resolve(this.plugin.home.moreTides())
      .then(() => this.tideAnswered())
      .catch((error) => console.error('Home: could not load more', error));
  }

  // The host answered: with no note under today's rows the vault has nothing to show, so the end card is drawn.
  tideAnswered() {
    if (this.tideCards().length) return;
    if (this.tagTopicNow?.() && (this.tideList || []).length) return; // (a topic, no card yet: asks on)
    this.tideLoadingAt = 0;
    this.drawFeed();
  }

  // How many tides were asked for today: the host's count (plugin.settings.tides, kept across a reopen), else what
  // the scroll asked for in this open.
  tideAskedCount(): number {
    const tides = this.plugin.settings && this.plugin.settings.tides,
      saved = tides && typeof tides.count === 'number' ? tides.count : 0;
    return Math.max(saved, this.tideAsked || 0);
  }

  // What an end card says (drawLookEnd asks; `source` is the end slot's source). There is no Keep going: the scroll
  // asks for every tide by itself (user, 2026-11-09).
  tideEnd(source: any = {}): EndState {
    if (!this.tideOn()) return { title: TODAY_END };
    if (source.tide) return { title: source.isDone ? ALL_SHOWN : TODAY_END };
    return { title: !canTopicGo(this) ? ALL_SHOWN : TODAY_END };
  }

  // Whether today's own end card is drawn (getLookPlan asks). With tides the rows of today run straight into them, so
  // it is not; it comes back only when the vault has no note left to show (the one end card, "You've seen everything").
  // A host without tides keeps it as it was.
  tideShowsTodayEnd(): boolean {
    if (!this.tideOn()) return true;
    if (this.tagTopicNow?.()) return false; // (a topic draws no today row, so no end card of today's either)
    if (this.tideCards().length || this.tideIsLoading()) return false;
    return getTideEnd(0, this.tideAskedCount()).isDone;
  }

  // Under today's rows: a section for every tide row, the rows near the viewport filled (drawLookFeed calls this
  // before placeLook; the others are filled as the scroll comes near: home-tides-window.ts).
  tideDraw(feed) {
    this.tideRows = [];
    this.tideSections = new Map();
    this.tideMarks = new Map();
    this.tideWindowAt = undefined; // (the first look after placing always runs: today's rows had no height yet here)
    if (!this.tideOn()) return;
    this.tideDrawnW = this.tideWidth();
    const { cards, rows } = this.tidePlan(this.tideDrawnW);
    if (!cards.length) return;
    this.tideRows = rows;
    for (const card of cards) this.tideKnow(card);
    const entries = rows.map((row) => this.tideMakeRow(feed, row)),
      scroller = this.contentEl,
      near = new Set(
        getTideKeep(this.tideHeightsRead(), {
          top: this.tideViewTop(),
          h: (scroller && scroller.clientHeight) || FALLBACK_VIEW_H
        }).wake
      ),
      filled = entries.filter((entry) => near.has(entry.key));
    for (const entry of filled) this.tideFillRow(entry);
    this.tideReport(this.tideRowsCards(filled.map((entry) => entry.row)));
  }

  // The tide rows of the cards as they stand, planned at total px (the cards with their pictures dealt too).
  tidePlan(total: number): { cards: any[]; rows: any[] } {
    const cards = this.tideArt(this.tideCards());
    if (!cards.length) return { cards, rows: [] };
    // (today's end bar is not drawn with tides: getLookPlan keeps its part for the last end card)
    const todayEnd = (this.lookParts || []).find((item) => !item.isTide && item.part.source.kind === 'end');
    const rows = getTideRows(cards, {
      total,
      layout: this.layout === 'phone' || this.layout === 'narrow' ? this.layout : 'look',
      asked: getTopicAsked(this, cards.length),
      end: this.lookEnd || (todayEnd && todayEnd.part),
      date: getToday(),
      grow: this.tideGrow,
      pool: getTilePool(typeof this.getCardArt === 'function' ? this.getCardArt() : [])
    }).rows;
    for (const art of getTileArtCards(rows)) this.lookCards?.set(art.id, art); // (the pictures of the wordless parts)
    return { cards, rows };
  }

  // Where the reader is, for the draw: the saved place of a Back, the place before the feed was emptied, the scroll.
  tideViewTop(): number {
    return this.wantScroll || this.drawScrollTop || (this.contentEl && this.contentEl.scrollTop) || 0;
  }

  // One card per tide with no picture of its own takes one from the Art folder (not the hero's two), on desktop and
  // on the phone; there the card sits on it as on desktop, never a media card (home-tides-rows.ts).
  tideArt(cards: any[]): any[] {
    if (typeof this.getCardArt !== 'function') return cards;
    const options = { folder: this.getCardArt(), settings: this.plugin.settings, seed: getToday() };
    return getTideArtWithBoards(cards, { ...options, isLean: this.layout === 'phone' });
  }

  // A tide card (and its picture, as spare art) where drawLookSource finds it; Later and Never are its quiet links.
  tideKnow(card) {
    this.lookCards.set(card.id, { ...card, actions: (card.actions || []).filter((act) => !QUIET.has(act.id)) });
    const path = card.pic && card.pic.path;
    if (path) this.lookCards.set('art:' + path, { id: 'art:' + path, type: 'picture', kind: 'picture', pic: card.pic });
  }

  // The width the tide rows are packed at: the feed's, capped at the board's as today's rows are (a column: the
  // feed's).
  tideWidth(): number {
    const width = this.getFeedWidth();
    // (the phone: the width a card has, measured off today's column; the screen minus its sides where none is drawn)
    if (this.layout === 'phone') return this.tidePhoneWidth(width);
    return this.layout === 'look' ? Math.min(width, LOOK_BOARD_W) : width;
  }

  tidePhoneWidth(feedWidth: number): number {
    const stage = this.feedEl && this.feedEl.querySelector ? this.feedEl.querySelector('.wh-ph-stage') : null;
    return (stage && stage.clientWidth) || Math.max(0, feedWidth - PHONE_SIDES);
  }

  // A row's section and stage, at the height the row will have (a column's kept height from last time, if any) and
  // asleep until tideFillRow draws its slots.
  tideMakeRow(feed, row) {
    const isPhone = this.layout === 'phone',
      section = feed.createEl('section', {
        cls: 'wh-l2-row wh-l2-tide wh-l2-asleep' + (isPhone ? ' wh-ph-lane' : ''),
        attr: { 'data-row': row.key }
      }),
      stage = section.createDiv({ cls: 'wh-l2-stage' + (isPhone ? ' wh-ph-stage' : '') }),
      known = this.tideKnownHeights && this.tideKnownHeights[row.key],
      height = this.layout === 'look' ? getTideRowHeight(row) : known || getTideRowHeight(row),
      entry = { key: row.key, row, section, stage, items: [] as any[], isAwake: false };
    section.style.height = height + 'px';
    if (!this.tideSections) this.tideSections = new Map();
    this.tideSections.set(row.key, entry);
    return entry;
  }

  // A row's slots drawn into its stage (a phone Motif in a box of its own, its parts placed in it, as the horn's are).
  tideFillRow(entry) {
    const { row, section, stage } = entry,
      isPhone = this.layout === 'phone',
      host = isPhone && row.motif ? stage.createDiv({ cls: 'wh-ph-pair wh-ph-motif' }) : stage;
    entry.items = row.parts.map((part, index) => {
      const slot = this.drawLookPart(host, part);
      if (isPhone) slot.addClass('wh-ph-part');
      slot.style.setProperty('--i', String(getSlotOrder(index)));
      return { row: row.key, section, stage, host, part, el: slot, isTide: true, entry };
    });
    entry.isAwake = true;
    section.removeClass('wh-l2-asleep');
    if (this.layout !== 'look') section.style.height = ''; // (a column's row is as tall as its words)
    this.tideSyncParts();
  }

  // lookParts in page order: today's slots, then the slots of the awake tide rows in row order (changed in place).
  tideSyncParts() {
    const today = (this.lookParts || []).filter((item) => !item.isTide),
      tides = [...(this.tideSections || new Map()).values()].flatMap((entry) => entry.items);
    this.lookParts.splice(0, this.lookParts.length, ...today, ...tides);
  }

  // Slots just drawn (a row filled after the page was placed): each in its place, their buttons, clearance and words
  // fitted. Only these slots are measured, not the page.
  tidePlaceNew(items: any[]) {
    const total = this.tideWidth(),
      isColumn = this.layout !== 'look';
    for (const item of items) {
      this.tidePlaceItem(item, total, isColumn);
      if (this.layout === 'phone') this.phonePlaceNew(item); // (lines, then the card template: home-phone-card.ts)
    }
    fitLookChanged(this, { rows: [], isFlow: isColumn, parts: items });
  }

  // A width change: each Motif row laid out again at the new width (its parts keep their slots); false when one no
  // longer fits there, so the feed must be drawn again (that tide then turns to plain boxes).
  tideRelay(total: number): boolean {
    const platform = this.layout === 'phone' ? 'phone' : 'desktop';
    for (const row of (this.tideRows || []).filter((each) => each.motif)) {
      const tide = Number(row.key.match(/^tide(\d+)/)[1]),
        cards = getRelayCards(row.parts, this.lookCards),
        again = getMotifRow(cards, { motif: row.motif, platform, total, tide, padBottom: row.padBottom });
      if (!again || again.parts.length !== row.parts.length) return false;
      row.contentH = again.contentH;
      if (!row.parts.every((part, index) => applyRelay(part, again.parts[index]))) return false;
    }
    return true;
  }

  // The notes of a tide, reported once, the first time they are drawn.
  tideReport(cards) {
    const told = this.tideTold || (this.tideTold = new Set<string>()),
      fresh = cards.filter((card) => !told.has(card.id));
    if (!fresh.length || typeof this.plugin.home.tidesShown !== 'function') return;
    for (const card of fresh) told.add(card.id);
    const paths = fresh.flatMap((card) => card.paths || []);
    Promise.resolve(this.plugin.home.tidesShown(paths)).catch((error) =>
      console.error('Home: could not save the tide', error)
    );
  }

  // placeLook's hook: the tide slots in their places (the phone's are in the flow), then the between-rows pass.
  tidePlace() {
    const total = this.tideWidth(),
      isColumn = this.layout !== 'look';
    if (this.tideDrawnW !== undefined && total !== this.tideDrawnW) {
      this.tideDrawnW = total;
      if (!this.tideRelay(total)) {
        this.drawFeed();
        return;
      }
    }
    if (this.tideHeightsReset) this.tideHeightsReset(); // (a sleeping board row is as tall as its plan)
    for (const item of (this.lookParts || []).filter((each) => each.isTide)) this.tidePlaceItem(item, total, isColumn);
    if (this.tideFitMotifs()) return;
    this.tideMark();
    if (this.tideWindow) this.tideWindow(); // (today's rows have their heights now: look at the window again)
    this.tideWarm?.(); // (the boards of the next tides, in idle time: home-tides-warm.ts)
    this.tideCheck(); // (today's rows may not fill the screens: the first tide is asked for now, no tap needed)
  }

  tidePlaceItem(item, total: number, isColumn: boolean) {
    const row = (this.tideRows || []).find((each) => each.key === item.row);
    if (this.layout !== 'phone') this.tidePlaceSlot(item, total, isColumn);
    else if (row && row.motif) this.tidePlaceMotif(item, row, total);
  }

  // A phone Motif's part in its box: placed as the board places it, the box as tall as the Motif.
  tidePlaceMotif(item, row, total: number) {
    this.placeLookPart(item, item.part, total);
    const { host } = item;
    host.style.height = row.contentH + 'px';
  }

  // A phone Motif card whose words (or buttons) are taller than its shape's room would be cut by the curve: that tide's
  // rows are laid taller, step by step, and when no step holds the words it is drawn as plain boxes (they grow to their
  // words). True when the feed had to be redrawn (a tide whose rows are not the same rows after the change).
  tideFitMotifs(): boolean {
    if (this.layout !== 'phone') return false;
    const grow: Map<number, number> = this.tideGrow || (this.tideGrow = new Map<number, number>()),
      cut = new Set<number>();
    for (const item of (this.lookParts || []).filter((each) => each.isTide)) {
      const row = (this.tideRows || []).find((each) => each.key === item.row);
      if (row && row.motif && isCut(item.el.firstElementChild)) cut.add(Number(row.key.match(/^tide(\d+)/)[1]));
    }
    if (!cut.size) return false;
    for (const tide of cut) grow.set(tide, getNextGrow(grow.get(tide)));
    // (only the cut tides' rows are drawn again, in place; the feed only when a tide's rows are not the same rows)
    if (![...cut].every((tide) => this.tideRedo(tide))) {
      this.drawFeed();
      return true;
    }
    return this.tideFitMotifs(); // (the taller rows may still cut: the next step, until the words fit or turn plain)
  }

  tidePlaceSlot(item, total: number, isColumn: boolean) {
    const row = (this.tideRows || []).find((each) => each.key === item.row),
      isAuto = isColumn || !row,
      { section, stage } = item;
    this.placeLookPart(item, item.part, total);
    section.style.height = isAuto ? 'auto' : row.contentH + row.padBottom + 'px';
    stage.style.height = isAuto ? 'auto' : row.contentH + 'px';
  }
}

if (typeof module !== 'undefined') module.exports = { HomeTides, getToday };
