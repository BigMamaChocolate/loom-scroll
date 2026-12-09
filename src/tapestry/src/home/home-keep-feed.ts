// caps: none
// Tapestry (view): Home keeps its built feed across Back. Opening a note in Home's tab closes the view and Obsidian's
// Back makes a new one; building today's rows and the tides again was the slow part of Back. So onClose parks the feed
// element (with the lists it was drawn with) on the plugin (plugin.homeKeptFeed) and onOpen takes it back when nothing
// the feed shows has changed: a stamp of the layout, the width, the cards of every channel, the cards put away and the
// day must match. Every handler on a feed element is an act (home-acts.ts), so the kept elements are clickable under
// the new view. Any mismatch drops the kept feed and the page is drawn as always.
// Tested in Node: tapestry/test/home/home-keep-feed.test.js.
import type { HomeData, HomeRestPartState } from './home-view-state';
const { getFeedLayout } = require('./home-layout.ts');
const { markCardEditing } = require('./home-card-art.ts');
const { getToday } = require('./home-tides.ts');
const { isTideAppend } = require('./home-tides-append.ts');
const { stopTodayRows, watchTodayRows } = require('./home-today-rows-near.ts');

/** A width this close (px) to the parked one is the same width. */
const SAME_WIDTH_PX = 1;
/** The parts of a stamp left out when the size is not known yet (the size is checked once the page is drawn). */
const SIZE_KEYS = ['layout', 'width'];
/** The view's own lists the kept feed was drawn with: they ride along with the element. */
const KEPT_FIELDS = [
  'data',
  'lookParts',
  'tideSections',
  'tideRows',
  'tideMarks',
  'tideList',
  'tideAsked',
  'cardEls',
  'tideNearKeys',
  'tideDrawnW',
  'tideGrow',
  'tideTold',
  'lookCards',
  'lookPlan',
  'lookData',
  'lookSpare',
  'quoteShown',
  'planCards',
  'planById',
  'fillPool',
  'shown'
];

type Size = { layout: string; width: number };
type Stamp = Record<string, unknown> & { layout: string; width: number };

/** The keys of the stamp that differ (everything but the size, which the drawn page is asked about). */
function getKeepStampMiss(kept: Stamp, fresh: Stamp): string[] {
  const keys = new Set([...Object.keys(kept), ...Object.keys(fresh)]);
  return [...keys].filter(
    (key) => !SIZE_KEYS.includes(key) && JSON.stringify(kept[key]) !== JSON.stringify(fresh[key])
  );
}

interface HomeKeepFeed extends HomeRestPartState {}
class HomeKeepFeed {
  // Today's date (local), so a feed from yesterday is never taken.
  keepFeedDay(): string {
    return getToday();
  }

  // The size a feed is built for: its layout (from the feed's width) and the pane's width. The pane's, not the
  // feed's: that one changes by the scrollbar's 30 px between an empty page and a full one.
  keepFeedSize(): Size {
    return {
      layout: getFeedLayout(this.getFeedWidth(), this.isPhoneHero()),
      width: (this.contentEl && this.contentEl.offsetWidth) || 0
    };
  }

  // What the feed on the page shows: the size it is built for, every channel's cards, what is put away, the day and the
  // settings that change how it looks.
  keepFeedStamp(size: Size = this.keepFeedSize()): Stamp {
    const page: Partial<HomeData> = this.data || {},
      settings = this.plugin.settings || {};
    return {
      ...size,
      // (the tide channel: each card's id and stamp, in order, as isTideAppend compares them)
      tide: (this.tideList || []).map((card) => [card.id, card.stamp === undefined ? null : card.stamp]),
      // (today's feed channel: the ids of its cards, in order. A card's stamp is not compared: some cards (the recap)
      // are made again with a new stamp whenever the mapper runs. Changed words are drawn by the page's own refresh,
      // refreshAfterStart, which compares the page data the kept feed was drawn from with the channels)
      today: (page.feed || []).map((card) => card.id),
      hidden: [...(this.hidden || [])],
      day: this.keepFeedDay(),
      open: [...(this.lookOpen || [])],
      gone: [...(this.lookGone || [])],
      away: !!this.lastAway,
      settings: JSON.stringify([settings.cardArt, settings.feed, settings.art])
    };
  }

  // onClose: the feed leaves the page and waits on the plugin. The observers let go first; the closing view gives up
  // the lists (a frame it still has queued then finds nothing to do to the elements the next view will use).
  keepFeedPark() {
    stopTodayRows(this); // (today's rows: the observer goes with the closing view, whatever comes next)
    const feed = this.feedEl;
    this.plugin.homeKeptFeed = undefined;
    if (this.plugin.useMock || !feed || !this.layout || !this.lookParts) return;
    if (this.lookRedraw) {
      // (a draw still queued, e.g. from changes held during the opening: drawn now, as the stamp below says it was)
      clearTimeout(this.lookRedraw);
      this.lookRedraw = 0;
      this.drawFeed();
    }
    this.keepFeedCloseEdit();
    this.tideWindowStop();
    // (the tab is already gone when onClose runs and cannot be measured: the pane width is the one fit() saw last)
    const stamp = this.keepFeedStamp({ layout: this.layout, width: this.keepPaneWidth || this.keepFeedSize().width }),
      scrollTop = this.contentEl.scrollTop || 0,
      fields: Record<string, unknown> = {};
    for (const name of KEPT_FIELDS) {
      fields[name] = this[name];
      this[name] = undefined;
    }
    feed.remove();
    this.feedEl = null;
    this.plugin.homeKeptFeed = { el: feed, stamp, fields, scrollTop };
  }

  // A picture edit open on a card is dropped unsaved (its listeners belong to the closing view).
  keepFeedCloseEdit() {
    const draft = this.cardArtDraft;
    if (!draft || !draft.slot) return;
    markCardEditing(this.root, draft.slot, { isHero: draft.isHero, isOn: false });
    draft.slot.querySelector('.wh-l2-artedit')?.remove();
    this.cardArtDraft = null;
  }

  // onOpen, after the channels are read and before the first draw: whether a parked feed shows what this page would
  // draw. Says so for draw() (keepFeedPlace); otherwise the parked feed is dropped.
  keepFeedTake(): boolean {
    this.keepFeedTaken = undefined;
    const kept = this.plugin.homeKeptFeed;
    if (!kept) return false;
    let miss = getKeepStampMiss(kept.stamp, this.keepFeedStamp());
    // (tides that only came after the park, e.g. a load still on its way when the note opened: the parked rows stay
    // and the new ones are appended, as on a page that is open: home-tides-append.ts)
    const parkedTides = kept.fields.tideList || [];
    this.keepFeedAppend = undefined;
    if (miss.join() === 'tide' && isTideAppend(parkedTides, this.tideList || [])) {
      this.keepFeedAppend = this.tideList;
      miss = [];
    }
    if (this.plugin.useMock || miss.length) {
      this.keepFeedMiss = { keys: miss, at: 'take' }; // (a plain field for debugging: which keys made the stamp miss)
      this.keepFeedDrop();
      return false;
    }
    this.keepFeedTaken = kept;
    return true;
  }

  // draw(), once the page has its feed element: the parked feed takes its place when the size is the same as well.
  // True when it did, so no feed is drawn.
  keepFeedPlace(): boolean {
    const kept = this.keepFeedTaken;
    this.keepFeedTaken = undefined;
    if (!kept || !this.feedEl) return false;
    const size = this.keepFeedSize();
    if (size.layout !== kept.stamp.layout || Math.abs(size.width - kept.stamp.width) > SAME_WIDTH_PX) {
      this.keepFeedMiss = {
        keys: ['layout', 'width'],
        at: 'place',
        kept: [kept.stamp.layout, kept.stamp.width],
        now: [size.layout, size.width]
      };
      this.keepFeedDrop();
      return false;
    }
    this.feedEl.replaceWith(kept.el);
    this.feedEl = kept.el;
    Object.assign(this, kept.fields);
    this.layout = kept.stamp.layout;
    this.tideWindowAt = undefined; // (the first look after placing always runs)
    this.markLook();
    if (this.keepFeedAppend) {
      this.tideList = this.keepFeedAppend;
      this.tideAppend(); // (it ends by letting the observers watch the new sections too)
      this.keepFeedAppend = undefined;
    }
    this.tideWindowObserve(); // (the observers watch the kept sections again)
    watchTodayRows(this); // (so do today's rows: marked near and watched again)
    this.scanGlyphMotion?.(this.feedEl); // (so do the glyphs: the closed view's observer is gone)
    this.keepFeedTook = true;
    this.plugin.homeKeptFeed = undefined;
    return true;
  }

  // The plugin unloads, or the parked feed no longer matches: forget it.
  keepFeedDrop() {
    this.plugin.homeKeptFeed = undefined;
  }
}

if (typeof module !== 'undefined') module.exports = { HomeKeepFeed, getKeepStampMiss, KEPT_FIELDS };
