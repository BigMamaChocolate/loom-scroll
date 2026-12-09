// caps: none
// Tapestry (view): Home, the phone layout's topic filter ( the desktop never draws any of it). A filter
// icon sits in the sticky search pill where the back-to-top caret used to be (it pops in when the pill is caught); a
// tap opens a plain dropdown list under the pill: "Everything", then the topics (the tags of the
// notes), most cards first, six of them and a "See all" row for the rest (home-tag-topic-order.ts).
// One topic at a time. The list and the Find / Ask / Park results share the place under the pill, so only one is open
// (home-tag-menu-state.ts). A picked topic narrows the tide cards BEFORE the rows are laid out (home-tides-topic.ts)
// and today's rows are not drawn at all (tagTodayRows); the pick is remembered in settings.homeTag.
// Tested in Node: tapestry/test/home/home-tag-filter-view.test.js; the pure parts have their own tests.
import type { HomeRestPartState } from './home-view-state';
const { getTagCounts, getTopicLabel } = require('./home-tag-topics.ts');
const { startFrame } = require('../pieces/owned-timers.ts');
const { getTopicOrder } = require('./home-tag-topic-order.ts');
const { isRepeatCard } = require('./home-tag-filter-cards.ts');
const { getNextMenu } = require('./home-tag-menu-state.ts');
const { getFeedSections } = require('./home-tag-filter-sections.ts');
const { drawSvgInto } = require('../art/svg-nodes.ts');
const { getTopicFeed } = require('./home-tides-topic.ts');
const { getPhoneTypeScroll, PHONE_PIN } = require('./home-hero-state.ts');
const { getCleanHomeTag } = require('../../../shuttle/src/home/home-tag-setting.ts');

const EVERYTHING = 'Everything';
const SEE_ALL = 'See all'; // (no number: design laws, Words)
// the funnel of the approved mock (lucide "filter"): drawn in the current colour, ink, or ochre when a topic is picked
const FILTER_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>';

interface HomeTagFilter extends HomeRestPartState {}
class HomeTagFilter {
  // The picked topic (a tag key, '' = Everything). Read from the saved settings at first; always '' off the phone.
  tagTopicNow(): string {
    if (!this.isPhoneHero || !this.isPhoneHero()) return '';
    if (this.tagTopic === undefined) this.tagTopic = getCleanHomeTag(this.plugin?.settings?.homeTag);
    return this.tagTopic;
  }

  // What the feed draws for the topic as the cards stand.
  tagSectionsNow() {
    const feed = getTopicFeed(this);
    return getFeedSections({
      topic: this.tagTopicNow(),
      cardCount: this.tideCards().length,
      isExhausted: feed.isExhausted
    });
  }

  // Today's rows: none under a topic (they are not drawn, not hidden after the fact).
  tagTodayRows(rows: any[]): any[] {
    return this.tagSectionsNow().isTodayShown ? rows : [];
  }

  // The end of the phone's feed draw (home-look-phone-draw.ts). A finished, empty topic says so quietly; the line drawn
  // is remembered so a later answer can tell if it changed. Under a topic the feed is at least a screen tall, so the
  // page can always scroll far enough to catch the pill: the filter icon is on the caught pill, and a short page
  // (no card, or one) must never leave the reader unable to get back to Everything.
  tagFeedFinish(feed: any) {
    const line = this.tagSectionsNow().emptyLine,
      height = this.tagTopicNow() && this.contentEl ? this.contentEl.clientHeight : 0;
    this.tagDrawnEmpty = line;
    const { style } = feed;
    style.minHeight = height ? height + 'px' : ''; // (the feed element is this view's own, handed in by its draw)
    if (line) feed.createDiv({ cls: 'wh-ph-empty', text: line });
  }

  // Whether the empty line is not what is on the page (a new answer then draws the feed instead of appending to it).
  tagEmptyChanged(): boolean {
    return this.tagSectionsNow().emptyLine !== (this.tagDrawnEmpty || '');
  }

  // The filter icon and its list, in the pill's wrapper (drawPhoneHero calls this).
  tagFilterDraw(wrap: any) {
    this.tagMenu = 'none';
    this.tagFilterButton = wrap.createEl('button', {
      cls: 'wh-ph-filter',
      attr: { type: 'button', 'aria-label': 'Filter by topic', 'aria-expanded': 'false', tabindex: '-1' }
    });
    drawSvgInto(this.tagFilterButton, FILTER_ICON);
    this.tagFilterList = wrap.createDiv({ cls: 'wh-ph-topics', attr: { role: 'menu' } });
    this.registerDomEvent(this.tagFilterButton, 'click', () =>
      this.tagFilterSet(getNextMenu(this.tagMenu, 'filter-tap'))
    );
    this.registerDomEvent(this.tagFilterList, 'click', (event: any) => {
      const find = (selector: string) => (event.target?.closest ? event.target.closest(selector) : null);
      if (find('[data-see-all]')) {
        this.tagAll = true; // (the rest of the topics open in the same list)
        this.tagFilterFill();
        return;
      }
      const row = find('[data-topic]');
      if (row) this.tagFilterPick(row.getAttribute('data-topic') || '');
    });
    // (bound once: the page can be drawn again in this layout, and the handler reads the current list)
    if (typeof document !== 'undefined' && !this.tagOutsideBound) {
      this.tagOutsideBound = true;
      this.registerDomEvent(document, 'pointerdown', (event: any) => this.tagFilterOutside(event));
    }
    this.tagFilterSync();
  }

  // A tap anywhere else closes the list.
  tagFilterOutside(event: any) {
    const target = event.target;
    if (target?.closest && target.closest('.wh-ph-topics, .wh-ph-filter')) return;
    this.tagFilterSet(getNextMenu(this.tagMenu, 'outside'));
  }

  // The pill was caught or let go: the icon is reachable only while caught, and a list left open closes.
  tagFilterCaught(isCaught: boolean) {
    this.tagFilterButton?.setAttr('tabindex', isCaught ? '0' : '-1');
    if (!isCaught) this.tagFilterSet(getNextMenu(this.tagMenu, 'outside'));
  }

  // The Find / Ask / Park results opened or closed (drawDrop tells): the topic list gives way, never both.
  tagFilterResults(isOpen: boolean) {
    this.tagFilterSet(getNextMenu(this.tagMenu || 'none', isOpen ? 'results-open' : 'results-close'));
  }

  // Show the menu that is open ('topics' draws the list; opening it clears the results panel first).
  tagFilterSet(menu: string) {
    if (!this.tagFilterList || menu === this.tagMenu) return;
    this.tagMenu = menu;
    this.tagAll = false; // (each time the list opens it is the short one)
    const isOpen = menu === 'topics';
    this.tagFilterList.toggleClass('is-open', isOpen);
    this.tagFilterButton.setAttr('aria-expanded', String(isOpen));
    if (!isOpen) return;
    this.tagFilterFill();
    if (!this.box.drop) return;
    this.box.setDrop(null);
    this.drawDrop();
  }

  // How many cards each topic has: the notes the scroll will deal (it loads lazily, so the loaded cards alone would
  // name almost nothing when the page has just opened), and the loaded cards for any tag the host did not count.
  tagFilterCounts(): Record<string, number> {
    const known = this.plugin?.home?.tideTopics ? this.plugin.home.tideTopics() : {};
    return { ...getTagCounts((this.tideList || []).filter((card: any) => !isRepeatCard(card))), ...known };
  }

  // The list: Everything first, then the topics, most cards first, the first six; "See all" (no number) opens the rest.
  // The picked topic is always in it.
  tagFilterFill() {
    const current = this.tagTopicNow(),
      order = getTopicOrder(this.tagFilterCounts(), { current, isAll: !!this.tagAll });
    this.tagFilterList.empty();
    for (const key of ['', ...order.topics]) {
      const isCurrent = key === current;
      this.tagFilterList.createEl('button', {
        cls: 'wh-ph-topic-item' + (isCurrent ? ' is-current' : ''),
        text: key ? getTopicLabel(key) : EVERYTHING,
        attr: { type: 'button', role: 'menuitemradio', 'aria-checked': String(isCurrent), 'data-topic': key }
      });
    }
    if (order.hasMore)
      this.tagFilterList.createEl('button', {
        cls: 'wh-ph-topic-item wh-ph-topic-more',
        text: SEE_ALL,
        attr: { type: 'button', role: 'menuitem', 'data-see-all': '1' }
      });
  }

  // A tap on a row: the list closes, the pick is kept in the plugin's data, the feed is drawn again for it.
  tagFilterPick(key: string) {
    this.tagFilterSet(getNextMenu(this.tagMenu, 'pick'));
    if (key === this.tagTopicNow()) return;
    this.tagTopic = key;
    if (this.plugin?.settings) this.plugin.settings.homeTag = key;
    Promise.resolve(this.plugin?.saveSettings?.()).catch((error) =>
      console.error('Home: could not save the topic', error)
    );
    this.tagFilterSync();
    this.tideLoadingAt = 0; // (an ask for the old topic no longer blocks the next one)
    const top = getPhoneTypeScroll(this.getPhonePillTop(), PHONE_PIN.stickTop);
    if (this.contentEl.scrollTop > top) this.contentEl.scrollTop = top; // (the new list starts under the pill)
    this.drawFeed();
    // (a shorter page can no longer scroll to the pill: the browser clamps the scroll after this call, so the pill's
    // caught state is read again then)
    this.syncPhonePin?.();
    if (typeof window !== 'undefined' && window.requestAnimationFrame) startFrame(this, () => this.syncPhonePin?.());
  }

  // The icon is "on" (the palette's ochre) while a topic is picked.
  tagFilterSync() {
    const current = this.tagTopicNow();
    this.tagFilterButton?.toggleClass('is-on', !!current);
    this.tagFilterButton?.setAttr('aria-label', current ? 'Filter: ' + getTopicLabel(current) : 'Filter by topic');
  }
}

if (typeof module !== 'undefined') module.exports = { HomeTagFilter, FILTER_ICON };
