// caps: none
// Tapestry (view): Home: the Obsidian view. It holds the state and opens and closes the page; the rest of its
// methods come from the work-home-* files.
import type { HomeViewState, HomePlugin } from './home-view-state';
const { HomeBox } = require('./home-box-state.ts');
const { ItemView } = require('obsidian');

/** How often (ms) the clock and greeting refresh. */
const WH_CLOCK_TICK_MS = 20000;
/** The box takes focus this long (ms) after the page opens. */
const WH_FOCUS_DELAY_MS = 30;
const { HOME_PARTS } = require('./home-parts.ts');
const { mixInMethods } = require('./home-mix-methods.ts');
const { startTimeout } = require('../pieces/owned-timers.ts');
const { stopRestoreScroll } = require('./home-keep-scroll.ts');

const VIEW_HOME = 'work-assistant-home';

// (the shared fields and the parts' methods are named in home-view-state.ts)
interface WorkHomeView extends HomeViewState {}
class WorkHomeView extends ItemView {
  constructor(leaf: HomeViewState['leaf'], plugin: HomePlugin) {
    super(leaf);
    // navigable: a note tapped on Home opens in this tab (not a new one), so Back returns to Home
    this.navigation = true;
    this.plugin = plugin;
    this.box = new HomeBox(); // the typed text, the mode, what sits under the box, the highlighted find result
    this.hidden = new Set(); // feed cards put away this open (Later / Never / It's done also save, see plugin.away)
    // the zones and cards; plugin.getHomeNow() fills them (plugin.getHomeData() on the harness page)
    this.data = { now: null, meeting: null, since: null, recent: [], shelf: [], feed: [] };
    this.first = true;
    this.shown = []; // the feed cards as drawn, in order
    this.cardEls = new Map(); // card id -> its article, so a changed card is redrawn in place
    this.waiting = []; // new cards that join the feed only when the page is back at the top
    this.pending = null; // the newest build, whose feed replaces data.feed when the waiting cards join
    this.layout = ''; // the width class the feed was built for: "look" rows, or "narrow" (one card to a line)
  }
  getViewType() {
    return VIEW_HOME;
  }
  getDisplayText() {
    return 'Home';
  }
  getIcon() {
    return 'home';
  }

  async onOpen() {
    this.contentEl.addClass('wh-host');
    // (no new open here: Back from a note re-runs onOpen and must keep the scroll order; plugin.openHome() starts it)
    this.startPhoneLayout(); // (a phone, or a pane under 900 px: known before the first draw)
    // (the phone has no landing: its feed draws and loads at once; an unfinished start card opens the hero small)
    this.holdSmall = !this.isPhoneHero() && this.isStartOpen(); // (home-hero.ts: no sync swings it back to the landing)
    this.first = !this.isPhoneHero() && !this.holdSmall;
    this.feedReady = false;
    this.isStartDone = !!this.plugin.useMock; // (false until the rule jobs are done: late data waits for a reader)
    this.isLateHeld = false;
    this.contentEl.empty();
    this.root = this.contentEl.createDiv({ cls: this.first ? 'wh-home is-first' : 'wh-home' });
    this.root.toggleClass('wh-ph-on', this.isPhoneHero());
    // The page draws at once from the findings stored last time (a quick look); the rule jobs run on after it and the
    // page is drawn again when they are done (refreshAfterStart). The last await is the load: from the read of the
    // channels to their subscription below nothing yields, so no change slips between what is drawn and what is
    // watched.
    try {
      if (this.plugin.useMock) this.data = await this.plugin.getHomeData();
      else {
        await this.plugin.home.load();
        this.data = this.plugin.getHomeNow();
      }
    } catch (error) {
      console.error('Home: could not read the notes', error);
    }
    // (the tides are read once, before the first draw)
    if (!this.plugin.useMock) this.tideRead(this.plugin.home.channels);
    // (a feed parked when this tab went to a note is taken back when nothing it shows changed: home-keep-feed.ts)
    this.keepFeedTake();
    this.draw();
    this.checkBoardArtOnOpen(); // (the boards' pictures: asked at most once a day, Home draws again when new ones came)
    this.actsListen(); // (one listener per event type runs the acts of the feed's elements, home-acts.ts)
    this.applyLook();
    // The hero is never scroll-linked: wheel, keys and the scrollbar all just scroll the page (native scrolling), and
    // past 40 px the hero switches once to collapsed; near the top it switches back (home-hero.ts).
    this.registerDomEvent(this.contentEl, 'scroll', () => this.onHeroScroll(), { passive: true });
    this.watch = new ResizeObserver(() => this.fit());
    this.watch.observe(this.contentEl);
    this.fit();
    this.syncHero(); // the first open: the state follows the real scroll position
    this.showStartCard(); // (an unfinished start card: the page opens with it on screen, home-hero.ts)
    this.markFeedReady(); // (Back from a note: the feed returns to where it was, home-keep-scroll.ts)
    this.registerInterval(window.setInterval(() => this.tick(), WH_CLOCK_TICK_MS));
    // the channels tell the page what changed (note edits reach them through plugin.home's vault events, after 2 s of
    // quiet)
    if (!this.plugin.useMock) {
      this.watchChannels();
      // (a failed start ends early, so the page asks once more either way; the failure itself is logged by the runner
      // and by the plugin, which starts the wire when the layout is ready)
      Promise.allSettled([this.plugin.home.start()]).then(() => this.refreshAfterStart());
    }
    // (the phone layout keeps the field unfocused, on a desktop pane too: a focused field blocks the unfold, the
    // keyboard would cover the hero, and the focus would scroll the pill to the top)
    // (preventScroll: focusing must never move the page, or Back from a note loses its place)
    if (!this.isPhoneHero()) {
      startTimeout(this, () => this.input && this.input.focus({ preventScroll: true }), WH_FOCUS_DELAY_MS);
    }
    // the opening (once per app launch, home-opening-view.ts): the page is drawn, so it can be measured
    this.playOpening().catch((error) => console.error('Home: the opening failed', error));
  }

  // Listens to the channels of the plugin's wire: what changed arrives in onFeedChange / onTopChange.
  watchChannels() {
    const channels = this.plugin.home.channels;
    this.offs = [
      channels.subscribe('feed', (change) => this.onFeedChange(change)),
      channels.subscribe('zones', () => this.onTopChange()),
      channels.subscribe('shelf', () => this.onTopChange()),
      ...this.tideSubscribe(channels) // (resurfaced notes under today's end card, when the host has them)
    ];
  }

  // The AI choice changed while this Home is open (home-wire-choice.js, through plugin.applyLookAll). The plugin has a
  // new wire: this page lets go of the old wire's listeners, reads the new one and draws again, so the box's words, the
  // rows under the box and the feed (with the lines under its empty seats) follow the choice without a reopen.
  async followChoice() {
    if (!this.rest) return;
    const isLive = !this.plugin.useMock;
    if (isLive) await this.plugin.home.load();
    if (!this.rest) return; // (the page closed while the new wire was reading)
    if (isLive) {
      for (const off of this.offs || []) off();
      this.data = this.plugin.getHomeNow();
      this.tideRead(this.plugin.home.channels);
      this.watchChannels();
    }
    this.waiting = [];
    this.pending = null;
    this.syncBoxWords();
    this.drawFeed();
    this.drawWaiting();
    this.drawDrop();
    if (isLive) Promise.allSettled([this.plugin.home.start()]).then(() => this.refreshAfterStart());
  }

  // Asks the due Pinterest boards without waiting for them: the page is already drawn, and only a check that brought
  // something redraws it (a failed check changes nothing).
  checkBoardArtOnOpen() {
    if (typeof this.plugin.checkBoardArt !== 'function') return;
    this.plugin
      .checkBoardArt()
      .then((isChanged: boolean) => {
        if (isChanged && this.root && this.root.isConnected) this.drawFeed();
      })
      .catch((error: unknown) => console.error('Home: board pictures', error));
  }

  async onClose() {
    this.stopMediaPlayer?.();
    this.endOpening();
    this.stopPhoneLayout(); // (no redraw waits on a closed page)
    this.pinStop(); // (the desktop pinned bar's observer)
    this.phoneMicroStop(); // (the card side's small motions: no timer or observer outlives the page)
    this.stopGlyphMotion(); // (the glyphs' slow motion: its observer goes too)
    stopRestoreScroll(this); // (a scroll restore still looping writes nothing to the closed page)
    this.safeProbe?.remove(); // (the phone's safe-area probe leaves the page with the view)
    this.safeProbe = null;
    this.keepFeedPark(); // (the built feed waits on the plugin for the next Home: Back from a note)
    for (const off of this.offs || []) off();
    this.offs = [];
    if (this.watch) this.watch.disconnect();
    this.rest = null; // (what is still on its way when the page closes finds nothing to draw into)
    this.contentEl.empty();
  }

  // The rule jobs are done (plugin.home.start()). The first paint came from the findings stored last time, so a card
  // whose note changed since (same id, new words) is drawn again now: once, and only when the cards differ.
  refreshAfterStart() {
    if (!this.rest) return;
    const isHeld = this.holdLateChange?.(); // (the reader has scrolled: home-late-hold.ts)
    this.isStartDone = true;
    if (isHeld) return;
    const fresh = this.plugin.getHomeNow();
    const getDrawn = (page) => JSON.stringify([page.now, page.meeting, page.since, page.recent, page.shelf, page.feed]);
    if (getDrawn(fresh) === getDrawn(this.data)) return;
    this.onFeedChange({ added: [], updated: fresh.feed || [], removed: [] });
    if (!this.first) this.onTopChange(); // (on the hero-first screen the feed change above already redrew everything)
  }
}

mixInMethods(WorkHomeView, HOME_PARTS);

if (typeof module !== 'undefined') module.exports = { VIEW_HOME, WorkHomeView };
