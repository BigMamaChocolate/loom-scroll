// caps: none
/* eslint-disable local/function-verb-name, no-param-reassign --
   every method of this mixin starts with `tide` so no name collides with another slice of the Home view. */
// Tapestry (view): Home: the page as the between-rows pass reads it (plan: cards-and-scroll.md, Part 2; scroll
// speed-up).
// A slice of the Home view (mixed in by home-view.ts) beside home-tides.ts. tidePage() lists every slot of today as it
// is now and every tide row in order: an awake row from its slots (where they are), a sleeping row from the plan (its
// section's top plus each part's planned place), so the pass sees the whole page whether or not a row is filled.
// tideMark() runs applyBetweenRows (home-look-between.ts) over that page, puts its marks on the slots that exist and
// remembers them per row (tideMarks), so a row that wakes gets its marks back without a pass.
// Tested in Node: tapestry/test/home/home-tides-page.test.js (and home-tides.test.js).
const { applyBetweenRows } = require('./home-look-between.ts');
const { getCardArtLegacyId, getCardArtOf } = require('../../../shuttle/src/look/card-art.ts');

const PICTURE_TONES = new Set(['pic', 'tonal-pic', 'tonal-soft']);
const FALLBACK_VIEW_H = 900;

class HomeTidesPage {
  [member: string]: any;

  // Where a slot is now, from the feed's top (its planned rect where nothing can be measured: tests).
  tideRect(item, feedTop: number) {
    const box = item.el.getBoundingClientRect ? item.el.getBoundingClientRect() : null;
    return box && box.height ? { x: box.left, y: box.top - feedTop, w: box.width, h: box.height } : item.part.rect;
  }

  // The phone pair (the horn, or a Runner Motif) a slot is a piece of, or null.
  tidePair(item) {
    const host = item.el.parentElement;
    return host && host.classList && host.classList.contains('wh-ph-pair') ? host : null;
  }

  // The page as the between-rows pass reads it: every slot of today where it is now, grouped in its row (a phone pair
  // is one row; a new phone section with a label puts a label row between), then every tide row, asleep or awake.
  tidePage(): any[] {
    const feedTop = this.feedEl.getBoundingClientRect ? this.feedEl.getBoundingClientRect().top : 0,
      rows: any[] = this.tidePageToday(feedTop);
    for (const row of this.tideRows || []) rows.push(...this.tidePageRows(row, feedTop));
    return rows;
  }

  // Today's slots as page rows.
  tidePageToday(feedTop: number): any[] {
    const isPhone = this.layout === 'phone',
      rows: any[] = [];
    let last: any = null,
      lastSection: any = null;
    for (const item of (this.lookParts || []).filter((each) => !each.isTide && !this.tideIsHidden(each))) {
      const pair = this.tidePair(item),
        group = pair || item.row;
      if (isPhone && item.section !== lastSection && item.section.querySelector?.('.wh-ph-head'))
        rows.push({ key: 'label-' + item.row, parts: [], isLabel: true, y: 0 });
      lastSection = item.section;
      if (!last || last.group !== group || (isPhone && !pair)) {
        last = { key: item.row, group, y: 0, parts: [], isInterlock: !!pair };
        rows.push(last);
      }
      last.parts.push({ ...this.tideFacts(item), rect: this.tideRect(item, feedTop), item });
    }
    return rows;
  }

  // A phone slot with no box (a picture card the phone does not draw) is not on the page: the pass leaves it out, or it
  // would take the place of a card the reader sees (the first card under the hero is plain).
  tideIsHidden(item): boolean {
    return this.layout === 'phone' && item.el.offsetHeight === 0;
  }

  // One tide row as page rows: the row whole, or on the phone (a plain row) one page row per slot.
  tidePageRows(row, feedTop: number): any[] {
    const entry = this.tideSections && this.tideSections.get(row.key),
      isAwake = !!entry && entry.isAwake,
      isPhone = this.layout === 'phone',
      sectionTop =
        !isAwake && entry && entry.section.getBoundingClientRect
          ? entry.section.getBoundingClientRect().top - feedTop
          : 0,
      parts = row.parts.map((part, index) => {
        const item = isAwake ? entry.items[index] : undefined,
          rect = item
            ? this.tideRect(item, feedTop)
            : { x: part.rect.x, y: sectionTop + part.rect.y, w: part.rect.w, h: part.rect.h };
        return { ...this.tideFacts({ part }), rect, item };
      });
    const isInterlock = isPhone && !!row.motif;
    if (isPhone && !isInterlock)
      return parts.map((part) => ({ key: row.key, y: 0, parts: [part], isInterlock, isTide: true }));
    return [{ key: row.key, y: 0, parts, isInterlock, isTide: true }];
  }

  // The cards of some rows, each once and in the channel's order, for tideReport.
  tideRowsCards(rows: any[]): any[] {
    const ids = new Set<string>();
    for (const row of rows) for (const part of row.parts) if (part.source.kind === 'card') ids.add(part.source.cardId);
    return this.tideCards().filter((card) => ids.has(card.id));
  }

  // A slot as the pass sees it: its id, source and tone, its line of text, the picture it shows.
  tideFacts(item) {
    const part = item.part,
      card = part.source.kind === 'card' ? this.lookCards.get(part.source.cardId) : undefined,
      isText = !!card && card.type !== 'picture',
      line = (isText && (card.quote || card.text)) || undefined,
      hasPicture = !!card && !!card.pic && PICTURE_TONES.has(part.tone),
      picKey = part.art ? part.art.cardId : hasPicture ? card.pic.path : undefined;
    // (a picture the user chose for this card is theirs: the repeat rule leaves it alone)
    const entry = this.getArtKeyOf
        ? getCardArtOf(this.plugin.settings.cardArt, this.getArtKeyOf(part), getCardArtLegacyId(part.id))
        : {},
      isArtChosen = !!entry.path;
    return { id: part.id, source: part.source, tone: part.tone, art: part.art, line, picKey, isArtChosen };
  }

  // The between-rows pass over today + tides; its marks go on the slots that exist (set or cleared, so a resize starts
  // clean) and are remembered per tide row for the rows that are asleep or wake later.
  tideMark() {
    if (!this.lookParts || !this.feedEl) return;
    const ctx = {
      viewportH: (this.contentEl && this.contentEl.clientHeight) || FALLBACK_VIEW_H,
      isHeroFull: true,
      platform: this.layout === 'phone' ? 'phone' : 'desktop'
    };
    const { rows, faults } = applyBetweenRows(this.tidePage(), ctx),
      remembered = new Map<string, Record<string, any>>();
    for (const row of rows) {
      for (const part of row.parts) {
        if (part.item) this.tideMarkSlot(part.item, part);
        if (!row.isTide) continue;
        const marks = remembered.get(row.key) || {};
        const { isTonal, isArtGone, isLineDropped, isPlainInterlock, isPlainTone } = part;
        marks[part.id] = { isTonal, isArtGone, isLineDropped, isPlainInterlock, isPlainTone };
        remembered.set(row.key, marks);
      }
    }
    this.tideMarks = remembered;
    this.tideFaults = faults;
  }

  tideMarkSlot(item, marks) {
    const slot = item.el,
      isPic = item.part.tone === 'pic',
      isTonal = !!marks.isTonal && isPic;
    if (isPic) {
      slot.toggleClass('wh-l2-t-pic', !isTonal);
      slot.toggleClass('wh-l2-t-tonal-pic', isTonal);
    }
    if (isTonal) slot.dataset.isTonal = 'true';
    else delete slot.dataset.isTonal;
    slot.toggleClass('wh-l2-art-off', !!marks.isArtGone);
    slot.toggleClass('wh-l2-line-off', !!marks.isLineDropped);
    slot.toggleClass('wh-l2-plain-lock', !!marks.isPlainInterlock);
    this.tideMarkPlain(item, !!marks.isPlainTone);
  }

  // An accent card marked plain (Ph6) wears the plain tone s2 in place of its own; unmarked, its own tone comes back.
  tideMarkPlain(item, isPlain: boolean) {
    const { tone } = item.part;
    if (tone === 'pic' || tone === 's2' || (!isPlain && !item.isPlainOn)) return;
    item.isPlainOn = isPlain;
    item.el.toggleClass('wh-l2-t-' + tone, !isPlain);
    item.el.toggleClass('wh-l2-t-s2', isPlain);
    item.el.toggleClass('wh-ph-plain', isPlain);
  }
}

if (typeof module !== 'undefined') module.exports = { HomeTidesPage };
