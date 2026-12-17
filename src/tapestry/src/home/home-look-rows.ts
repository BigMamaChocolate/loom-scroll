// caps: none
// Tapestry (view): Work Home, Look 2: draws the feed as the Feed board's rows and places each real card in its slot.
// Look 2 is the only Work Home look (home-feed.ts hands the plan here). Slots and positions come from
// home-look-slots.ts (pure), shapes from art/look-shapes.ts, one motif per card from art/look-symbols.ts.
// Tested in Node: tapestry/test/home/home-look-rows.test.js.
const { getWhIsPicture } = require('../art/images.ts');
const { getLookRows, getLookNarrow } = require('./home-look-slots.ts');
const { checkLookRules } = require('./home-look-rules-live.ts');
const { findTodayEnd, getTodayRows } = require('./home-look-end.ts');
const { getSpareArt, getTakenArt, getUnusedPictures } = require('./home-look-pack.ts');
const { getBiteMask, getRadii, LOOK_CORNERS } = require('../art/look-shapes.ts');
const { getSlotPadding } = require('./home-phone-motif-assign.ts');
const { getFrameSvg } = require('./home-look-svg.ts');
const { drawSvgInto } = require('../art/svg-nodes.ts');
const { fitLookChanged } = require('./home-look-refit.ts');
const { placeLookEntries, setWrappersRedrawn } = require('./home-look-place.ts');
const { setInlineSide, setInlinePadding } = require('./home-look-inline-sides.ts');
const {
  getColumnPadding,
  getPaddingRole,
  getQuoteLeft,
  getCornerPadding,
  getTextPadding
} = require('../art/look-tokens.ts');
const { trimClampedTitles } = require('./home-look-card-words.ts');
const { setPicturePosition } = require('../art/picture-position.ts');
const { drawSlotGlyph } = require('./home-look-glyph.ts');
const { withDefaultGlyph } = require('./home-default-glyph.ts');
const { getSlotOrder, getTucks } = require('./home-look-motion.ts');
const { isReducedMotion } = require('./home-constants.ts');
const { getLookTitleSize } = require('./home-look-quote-text.ts');
const { fitSampleCard, isSampleCard, isSampleTitle } = require('./home-look-sample.ts');
const { HOME_ROW_NAMES_LOOK } = require('../../../shuttle/src/home/rows.ts');
const { setAct } = require('./home-acts.ts');
const { canWearArt, getPartShape } = require('./home-card-language.ts');
const { isTinyArt } = require('./home-look-acts.ts');
const { getFeedLayout, NARROW_AT } = require('./home-layout.ts');
const { getPartsOf } = require('./card-type-looks.ts');
const { drawParts, TEXT_PARTS } = require('./card-parts.ts');
const { getHeadWords } = require('./home-label-words.ts');
const { markLifeSeat } = require('./home-seat-marks.ts');
const { getWhObsidianDark } = require('../settings/settings-helpers.ts');
import type { LoomEl } from '../types/dom';
import type { PlacedPart, PlacedRect as Rect, PlacedRow } from '../types/look-pack';

const HEAD_H = 88;
const FEED_CAP = 1480;

type Size = { w: number; h: number };
type PlaceEntry = { item: any; part: PlacedPart; row: PlacedRow };
type TextCard = { el: LoomEl; kind: string; title: string; text: string; id: string };

/** Which padding a slot's words take: the board's, or the narrow column's (nothing is stretched any more). */
type PaddingKind = 'board' | 'column';
const PADDING_OF: Record<PaddingKind, (role: string, w: number, h: number) => string> = {
  board: getTextPadding,
  column: getColumnPadding
};
/** The Next event card's lines in one text: a calendar event's lines are told apart by a dot. */
const getMeetingText = (meeting): string => (meeting.lines || []).join(meeting.isDaily ? ' · ' : ' ');

class WorkHomeLook {
  [member: string]: any;

  // The root carries the look (and Obsidian's theme) as classes; the css hangs everything off them.
  markLook() {
    if (!this.root) return;
    this.root.toggleClass('wh-look', true);
    this.root.toggleClass('wh-l2-light', !getWhObsidianDark());
    // Obsidian's own reduced-motion setting is a class on the body that css cannot ask in a media query
    this.root.toggleClass('wh-l2-still', isReducedMotion());
    // (the edit's card is gone from the page: its mark goes too)
    if (!this.root.querySelector('.wh-l2-editing')) this.root.toggleClass('wh-art-editing', false);
  }

  // What the board needs to know: which zones have something to show, how many projects, which cards.
  getLookInput(plan) {
    const homeData = this.data || {},
      gone = this.lookGone || (this.lookGone = new Set());
    return {
      zones: {
        hasMeeting: !!homeData.meeting && !gone.has('meeting'),
        hasNow: !!homeData.now && !gone.has('now'),
        hasSince: !!(homeData.since && homeData.since.lines && homeData.since.lines.length) && !gone.has('since'),
        hasRecent: !!(homeData.recent && homeData.recent.length)
      },
      shelf: (homeData.shelf || []).length,
      open: Array.from<string>(this.lookOpen || []),
      cards: plan.cards.map((card) => ({
        id: card.id,
        type: card.type,
        isImageOnly: !!(getWhIsPicture(card) || card.imageOnly),
        pic: card.pic
      })),
      // the spare art: the cards that sit on art take it first, the covers get what is left
      art: getSpareArt(plan.pool || [])
    };
  }

  // The changed card is in its slot; the rows are drawn again once, however many cards changed.
  queueLookRedraw() {
    if (this.lookRedraw) return;
    this.lookRedraw = window.setTimeout(() => {
      this.lookRedraw = 0;
      this.drawFeed();
    }, 0);
  }

  // ---------- drawing ----------
  // (a waiting screenshot is a card of the Look back row, in its right slot: home-look-slots-low.ts)
  drawLookFeed(plan) {
    const feed = this.feedEl;
    this.stopMediaPlayer?.(); // (the feed is drawn again: a running player goes)
    feed.empty();
    feed.addClass('wh-l2-feed');
    feed.removeClass('wh-feed-sets'); // (drawFeed has already marked the look and cleared zonesEl and shelfEl)
    this.cardEls = new Map();
    this.lookPlan = plan;
    const width = this.getFeedWidth();
    const isPhone = this.isPhoneHero(); // (phone layout = a phone, or a Home pane under 900 px)
    this.layout = getFeedLayout(width, isPhone);
    this.lookData = { ...this.getLookInput(plan), quiet: this.plugin?.home?.quietSeats }; // (Personal: Capture)
    // (the phone plans from the board's rows at the board's width, as the narrow recipe does)
    const rows = this.getLookPlan(this.layout === 'narrow', isPhone ? FEED_CAP : Math.min(width, FEED_CAP));
    // (a picture card no slot draws hands its image back to the spare art, getLookRows gives it to a slot)
    const spare = (plan.pool || []).concat(getUnusedPictures(plan.cards, rows).map((card) => card.pic));
    this.lookCards = new Map([...plan.cards, ...getSpareArt(spare)].map((card) => [card.id, card]));
    // (the covers get the spare images the cards on art and the picture slots did not take)
    this.lookSpare = spare.slice(getTakenArt(rows));
    this.lookParts = [];
    this.quoteShown = new Set();
    this.drawStartCard?.(feed, isPhone); // (onboarding: the start card, ahead of the rows)
    if (isPhone) this.drawPhoneRows(feed, rows);
    else this.drawLookRows(feed, rows);
    this.tideDraw?.(feed); // (the tides under today's end card: home-tides.ts)
    this.placeLook();
  }

  // The board's rows, each behind its header (the phone draws its own: home-look-phone-draw.ts).
  drawLookRows(feed, rows) {
    for (const row of rows) {
      const section = feed.createEl('section', { cls: 'wh-l2-row', attr: { 'data-row': row.key } });
      const names = HOME_ROW_NAMES_LOOK[row.key];
      if (names) {
        const head = section.createDiv({ cls: 'wh-l2-head' });
        head.createDiv({ cls: 'wh-l2-rl', text: names[0] });
        if (names[1]) head.createDiv({ cls: 'wh-l2-rsub', text: names[1] });
        head.createDiv({ cls: 'wh-l2-rule' });
      }
      const stage = section.createDiv({ cls: 'wh-l2-stage' });
      row.parts.forEach((part, index) => {
        const slotElement = this.drawLookPart(stage, part);
        slotElement.style.setProperty('--i', String(getSlotOrder(index))); // the cascade's stagger (30 px a slot)
        this.lookParts.push({ row: row.key, section, stage, part, el: slotElement });
      });
    }
  }

  // One slot: a shape with the real card (or zone, cover, picture) in it; a card with no data keeps its place.
  drawLookPart(stage, part) {
    const tile = part.source.kind === 'tile' ? ' wh-l2-tile' : '',
      slotElement = stage.createDiv({ cls: 'wh-l2-part wh-l2-t-' + part.tone + tile, attr: { 'data-part': part.id } });
    this.drawMediaOrSource(slotElement, part);
    // (a wordless part the plan gave an Art picture, an empty tall part on the desktop: CL3)
    if (part.source.kind === 'tile' && part.art) this.drawLookArt(slotElement, part.art.cardId);
    // (the card's own picture, place and glyph from its ⚙ button: home-card-art.ts)
    this.applyCardArt?.(slotElement, part); // (and its ⚙; absent where only this mixin is tested)
    for (const img of Array.from<HTMLImageElement>(slotElement.querySelectorAll('.wh-pic-img')))
      this.watchLookArt(slotElement, img);
    return slotElement;
  }

  drawLookSource(slotElement, part) {
    const { source } = part,
      card = this.lookCards.get(source.cardId); // (undefined when the source is no card)
    this.recordSeatFilled(source, card);
    if (card && (getWhIsPicture(card) || card.imageOnly)) this.drawPicture(slotElement, card);
    else if (card) this.drawLookCardOnArt(slotElement, card, part);
    else if (source.kind === 'zone') this.drawLookZone(slotElement, source.zone);
    else if (source.kind === 'cover') this.drawLookCover(slotElement, source.index, part);
    else if (source.kind === 'end') this.drawLookEnd(slotElement, source);
    else if (source.kind === 'empty') this.drawLookEmptySeat(slotElement, part, source.label);
  }

  // A feed card with its spare picture behind it (a media card shows its own picture only, and on the phone every
  // note of the scroll by its tags' leaning: shuttle tag-lean.ts, home-phone-lean-rules.ts).
  drawLookCardOnArt(slotElement, card, part) {
    const isArtShown = this.phonePostArtShown ? this.phonePostArtShown(card) : !card.ownPictureOnly;
    if (part.art && isArtShown) this.drawLookArt(slotElement, part.art.cardId);
    this.drawLookCard(slotElement, card, part);
  }

  // A picture that fails to load, or is too small to stand in a window, leaves its slot a tonal card with its motif.
  watchLookArt(slotElement, img: HTMLImageElement) {
    const args = { slot: slotElement };
    setAct(img, 'error', { do: 'actDropArt', args });
    setAct(img, 'load', { do: 'actDropTinyArt', args });
    if (img.complete && img.naturalWidth && isTinyArt(img)) this.actDropArt(args, undefined, img);
  }

  // The spare picture behind a card that sits on art (Contradictions, Thin notes); css gives it its wash and scrim.
  drawLookArt(slotElement, artId: string) {
    const path = this.lookCards.get(artId)?.pic?.path,
      url = this.plugin.imageUrl(path);
    if (!url) return;
    slotElement.addClass('wh-l2-arted');
    const frame = slotElement.createDiv({ cls: 'wh-pic-frame' });
    const picture = frame.createEl('img', { cls: 'wh-pic-img', attr: { alt: '' } });
    this.setPictureSource(picture, path, url);
    setPicturePosition(picture, path, this.plugin.settings);
    setAct(picture, 'error', { do: 'actRemovePicture' });
  }

  // A feed card: the classic card (chip, title, text, every button) drawn inside the slot; Look 2 css restyles it.
  drawLookCard(slotElement, card, part) {
    const article = this.drawCard(slotElement, card);
    for (const name of Array.from<string>(article.classList))
      if (/^wh-(shape|size|tint)-|^wh-tinted$/.test(name)) article.classList.remove(name);
    article.addClass('wh-l2-card');
    markLifeSeat(slotElement, article); // (the sign-of-life line: css reads the seat's mark, not :has)
    article.dataset.l2 = part.id;
    this.cardEls.set(card.id, article);
    if (getPartsOf(card.type).includes('word')) this.paintWord(article);
    return article;
  }

  makeLookText({ el: slotElement, kind, title, text, id }: TextCard) {
    const body = slotElement.createDiv({ cls: 'wh-card wh-l2-card', attr: { 'data-l2': id } });
    const context = { lab: undefined, isContra: false, isQuote: false, fields: {} };
    // (the label part trims a label tail that repeats the title and draws no chip for an empty kind; this card has
    // always drawn its kind as given, so only a kind the part leaves as it is goes through it)
    const shown = kind ? getHeadWords({ tag: kind, from: '', title }).tag : '';
    const isKindKept = !!kind && shown === kind;
    const isKindHidden = !!kind && !shown; // (a kind that only says the title is not drawn at all)
    if (!isKindKept && !isKindHidden)
      body.createDiv({ cls: 'wh-card-head' }).createSpan({ cls: 'wh-chip', text: kind });
    drawParts(
      { view: this, element: body, card: { tag: kind, title, text }, context },
      isKindKept ? TEXT_PARTS : TEXT_PARTS.filter((part: string) => part !== 'label')
    );
    return body;
  }

  // The four zones as cards of their own slots; Later, Never (no memory: a zone is no card) and Got it close the slot.
  drawLookZone(slotElement, zone) {
    const homeData = this.data;
    if (zone === 'meeting') {
      const meeting = homeData.meeting,
        // (dated thoughts, if any, are links in the body text: home-meeting-thoughts.ts)
        card = this.makeMeetingCard(slotElement, meeting, getMeetingText(meeting)),
        acts = card.createDiv({ cls: 'wh-actions wh-push' });
      // (a calendar event opens the daily note of its day, made from the template when missing: home-daily-note.ts)
      const open = meeting.isDaily
        ? { label: 'Open day', act: 'actOpenDailyNote' }
        : { label: 'Open brief', act: 'actOpenNote' };
      this.makeHomeButton(
        acts,
        { label: open.label, style: 'solid' },
        { do: open.act, args: { target: meeting.path } }
      );
      this.drawZoneQuiet(acts, zone, meeting.tagged);
      if (!this.isPhoneHero()) this.drawDesktopRow(card, acts);
    } else if (zone === 'now') {
      const now = homeData.now,
        kind = String(now.label || 'Now').split(' · ')[0],
        card = this.makeLookText({ el: slotElement, kind, title: now.text, text: now.when, id: 'now' }),
        acts = card.createDiv({ cls: 'wh-actions wh-push' });
      this.makeHomeButton(
        acts,
        { label: 'Open note', style: 'solid' },
        { do: 'actOpenNote', args: { target: now.path } }
      );
      this.drawZoneQuiet(acts, zone, now.tagged);
      if (!this.isPhoneHero()) this.drawDesktopRow(card, acts);
    } else if (zone === 'since') {
      const lines = homeData.since.lines,
        text = lines.slice(1).join(' '),
        card = this.makeLookText({ el: slotElement, kind: 'Since you looked', title: lines[0], text, id: 'since' }),
        acts = card.createDiv({ cls: 'wh-actions wh-push' });
      this.drawSinceActs(acts, homeData.since);
    } else if (zone === 'recent') this.drawLookRecent(slotElement); // (home-look-recent.ts)
  }

  // A project cover: a window with a spare picture when the Art folder has one, a tonal card with its symbol when not.
  drawLookCover(slotElement, index, part) {
    const project = (this.data.shelf || [])[index];
    if (!project) return;
    // (the cover's picture is a spare from the art pool, a stand-in: a wide cover is words on its tone, CL2)
    const shape = getPartShape(part.rect, this.getFeedWidth(), this.layout === 'phone' ? 'phone' : 'desktop'),
      spare = canWearArt({ kind: 'other', shape, isStandIn: true }) ? this.lookSpare[index] : undefined,
      url = spare && this.plugin.imageUrl(spare.path);
    if (url) {
      const frame = slotElement.createDiv({ cls: 'wh-pic-frame' });
      const cover = frame.createEl('img', { cls: 'wh-pic-img', attr: { alt: '' } });
      this.setPictureSource(cover, spare.path, url);
      setAct(cover, 'error', { do: 'actRemovePicture' });
    } else slotElement.addClass('wh-l2-t-tonal');
    const name = slotElement.createEl('button', { cls: 'wh-l2-cover-name', attr: { type: 'button' } });
    name.createDiv({ cls: 'wh-card-title', text: project.name });
    if (project.sub) name.createDiv({ cls: 'wh-chip', text: project.sub });
    setAct(name, 'click', { do: 'actOpenNote', args: { target: project.path || project.name } });
    slotElement.setAttribute('data-cover', part.id);
    slotElement.parentElement?.classList.add('wh-l2-covers'); // (the stage is marked: css reads it, no :has)
  }

  drawLookEnd(slotElement, source = {}) {
    // (its words come from the tides when the host has them: home-tides.ts; the scroll goes on by itself)
    const end = this.tideEnd ? this.tideEnd(source) : { title: "That's everything for now" };
    slotElement.createDiv({ cls: 'wh-card-title', text: end.title });
    this.makeHomeButton(slotElement, { label: 'Back to the top', style: 'plain' }, { do: 'actBackToTop' });
  }

  // ---------- placing ----------
  // Every slot in pixels at the feed's width: the same slots re-packed into it (heights stay, circles stay circles).
  // Below 900 px there is no board: one card to a line, same corner sets, no interlock cuts.
  placeLook() {
    if (!this.lookParts) return;
    if (this.layout === 'phone') {
      this.phoneCardMainVars?.(); // (the main card's height follows the scroller: a resize or a turn comes here)
      this.placePhone(); // (one column in the flow; only the horn and the pokeball are placed: home-look-phone-draw.ts)
      this.tidePlace?.(); // (the tides, then the between-rows pass over the page: home-tides.ts)
      return;
    }
    const width = this.getPlaceWidth(),
      isNarrow = width < NARROW_AT;
    if (isNarrow !== (this.layout === 'narrow')) {
      this.drawFeed();
      return;
    }
    const total = Math.min(width, FEED_CAP);
    this.feedEl.style.setProperty('--wh-l2-w', total + 'px');
    this.feedEl.classList.toggle('wh-l2-narrow', isNarrow);
    // (the plan is kept: one slot can be placed again by itself, home-look-refit.ts fitLookSlot)
    const { rows } = (this.lookPlan = { rows: this.getLookPlan(isNarrow, total) as PlacedRow[], total });
    this.placeLookRows(rows, isNarrow ? width : total, isNarrow);
    for (const row of rows) this.setLookTucks(row);
    this.tidePlace?.(); // (the tides, then the between-rows pass over the page: home-tides.ts)
    checkLookRules({ settings: this.plugin?.settings, lookData: this.lookData, rows, total, isNarrow }); // (debugRules)
    // (the ⚙ only on picture and glyph slots, placed by each slot's shape once every slot has its place)
    // (the changed slots only; the ones off screen in the frames after: home-look-fit-later.ts)
    fitLookChanged(this, { rows, isFlow: isNarrow, parts: this.lookParts, canWait: true });
  }

  // Each slot of today's rows in its place at this width (a narrow column's rows grow to their words).
  placeLookRows(rows: PlacedRow[], total: number, isNarrow: boolean) {
    const byKey = new Map<string, PlacedRow>(rows.map((row) => [row.key, row])),
      entries: PlaceEntry[] = [];
    for (const item of this.lookParts) {
      const row = byKey.get(item.row);
      const part = row && row.parts.find((candidate) => candidate.id === item.part.id);
      if (!part || !row) continue;
      entries.push({ item, part, row });
    }
    // (all the writes, then all the reads, and so on: not one slot at a time)
    placeLookEntries(this, entries, total);
    for (const { item, row } of entries) {
      item.section.style.height = isNarrow ? 'auto' : HEAD_H + row.contentH + row.padBottom + 'px';
      item.stage.style.height = isNarrow ? 'auto' : row.contentH + 'px';
    }
  }

  // A part that sits in another part's bite enters with that part (its slot and its top), not on its own once its
  // lower top reaches the screen: the circle under the lead picture faded in after everything round it had arrived.
  setLookTucks(row: PlacedRow) {
    const tucks = getTucks(row.parts);
    row.parts.forEach((part, index) => {
      const item = this.lookParts.find((candidate) => candidate.row === row.key && candidate.part.id === part.id);
      if (!item) return;
      const tuck = tucks[index];
      item.el.style.setProperty('--i', String(getSlotOrder(tuck ? tuck.host : index)));
      if (tuck) item.el.style.setProperty('--wh-l2-tuck', tuck.drop + 'px');
      else item.el.style.removeProperty('--wh-l2-tuck');
    });
  }

  // The rows at this width: the board packed into it, or (below 900 px) the narrow recipe, one column. The narrow rows
  // come from the board's rows at its full width (the same cards and covers, in the same rows).
  getLookPlan(isNarrow: boolean, total: number): PlacedRow[] {
    // (an empty card gives its seat to the row's next card on the desktop; the phone keeps an empty partner)
    const board = getLookRows(this.lookData, isNarrow ? FEED_CAP : total, { isSeatGiven: !this.isPhoneHero?.() });
    this.lookEnd = findTodayEnd(board); // (with tides the board has no end bar; its part stays for the last end card)
    const rows = getTodayRows(board, !!this.tideShowsTodayEnd && !this.tideShowsTodayEnd(), this);
    return isNarrow ? getLookNarrow(rows, total) : rows;
  }

  placeLookPart(item, part: PlacedPart, total: number) {
    placeLookEntries(this, [{ item, part }], total);
    setWrappersRedrawn(this, item); // (a circle placed after the card that wraps it: that card gives its glyph up)
  }

  // The shape of a slot: its place, size, corners and mask (a text card in the narrow recipe grows to its words: its
  // height is a minimum, measured once the words are in), and the clearance of its quote caption from its curve.
  setLookShape(slotElement, part: PlacedPart, size: Size) {
    const { w, h } = size,
      isColumn = typeof part.rect.w !== 'number',
      style = slotElement.style;
    style.left = isColumn ? '' : part.rect.x + 'px';
    style.top = isColumn ? '' : part.rect.y + 'px';
    style.width = w + 'px';
    style.height = part.canGrow ? 'auto' : h + 'px';
    style.minHeight = part.canGrow ? h + 'px' : '';
    slotElement.classList.toggle('wh-l2-grow', !!part.canGrow);
    style.borderRadius = ''; // (the corners are a custom property and a marker class now: home-look-inline-sides.ts)
    setInlineSide(slotElement, 'border-radius', part.radius ?? getRadii(part.r ?? LOOK_CORNERS));
    const bite = part.bite;
    style.cssText += bite ? getBiteMask(bite) : ' -webkit-mask-image: none; mask-image: none;';
    style.padding = '';
    style.setProperty('--wh-l2-quote-left', getQuoteLeft(part.r?.[3] ?? 0) + 'px');
    style.setProperty('--wh-l2-quote-rise', (part.quoteRise ?? 0) + 'px');
  }

  // The words of a slot, first write: its padding (the rest of the words follow once the layout is read: setLookWords).
  // Returns the card (null for a picture slot).
  setLookText(item, size: Size, kind: PaddingKind) {
    const article = item.el.querySelector(':scope > .wh-l2-card:not(.wh-pic)');
    if (!article) return null;
    const slotId = item.part.id,
      role = getPaddingRole(slotId, this.isLookPhone()),
      corner = getCornerPadding(PADDING_OF[kind](role, size.w, size.h), item.part.r?.[0] ?? 0, role);
    // (a Runner Motif card keeps its words in its safe area, clear of every bite and tail)
    setInlinePadding(article, getSlotPadding(item.part, size, this.isLookPhone()) || corner);
    return article;
  }

  // The part as its glyph is drawn: on the phone a card with no glyph of its own gets a default one.
  getGlyphPart(part: PlacedPart): PlacedPart {
    const cardId = (part as { source?: { cardId?: string } }).source?.cardId;
    if (!this.isLookPhone?.()) return part;
    return withDefaultGlyph(part, cardId ? this.lookCards?.get(cardId) : undefined);
  }

  // Each slot with a motif gets its one symbol (and the lead picture its hairline frame), redrawn at the slot's size.
  drawLookLines(slotElement, part: PlacedPart, size: Size) {
    // (the card's own glyph and its place, from its ⚙ button, win over the slot's motif; a glyph drawn the same is
    // kept so its motion does not start over: home-look-glyph.ts)
    const glyph = drawSlotGlyph(slotElement, {
      part: this.getGlyphPart(part),
      size,
      entry: this.getPartArt?.(part) || {},
      // (desktop page only: a project cover's art is capped to a card's glyph size there, look-cover-scale.ts)
      isDesktop: !this.isLookPhone?.() && !this.feedEl?.classList.contains('wh-l2-narrow')
    });
    this.scanGlyphMotion?.(glyph); // (it moves slowly while on screen: home-glyph-motion.ts)
    if (!part.hasFrame || !part.bite) return;
    const frame = slotElement.createDiv({ cls: 'wh-l2-sym wh-l2-frame', attr: { 'aria-hidden': 'true' } });
    drawSvgInto(frame, getFrameSvg(size, part.bite));
  }

  // The words fit their slot (the existing fit: the lines are cut), then each clamped title is trimmed back to its last
  // whole word; redone on every placement (the full title is kept on the element and put back first).
  fitLookText(parts = this.lookParts) {
    const titles = parts.flatMap((item) => this.getLookTitles(item.el)).filter((title) => !isSampleTitle(title));
    for (const title of titles) {
      const full = title.dataset.full ?? title.textContent ?? '';
      title.dataset.full = full;
      title.textContent = full;
    }
    for (const item of parts) {
      const card = item.el.querySelector(':scope > .wh-l2-card:not(.wh-pic)');
      if (isSampleCard(card))
        fitSampleCard(card, parseFloat(getLookTitleSize(card, item.part.id, item.el.clientWidth)));
      else if (card) this.fitText(card);
    }
    this.trimLookTitles(titles);
  }

  // The titles of a slot the look clamps: a card's, and a cover's name (not the Recent zone's links, not a picture's).
  getLookTitles(slotElement): HTMLElement[] {
    return Array.from<HTMLElement>(slotElement.querySelectorAll('.wh-card-title')).filter(
      (title) => !title.children.length && !title.closest('.wh-pic')
    );
  }

  // A clamped title ends on a whole word and an ellipsis, not mid-word; the titles are trimmed together
  // (home-look-card-words.ts trimClampedTitles).
  trimLookTitles(titles: HTMLElement[]) {
    trimClampedTitles(titles);
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeLook };
