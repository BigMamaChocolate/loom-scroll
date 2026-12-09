// caps: none
// Tapestry (view): Home, the phone card template, the drawing side (the decisions are pure: home-phone-card-rules.ts).
// A phone card is pill, title, one body block (with one 12 px mute line under it: the "From ..." source and the
// detail, joined), and one button row at the foot: one solid button, at most one outline, then "..." (the list holds
// Later, Never and every other action: home-phone-menu.ts). This slice reshapes a drawn card into those slots once
// (shapePhoneCard) and fits it to its box on every placement (fitPhoneCard): the title drops to 15 px when it needs a
// third line (never an ellipsis), the body keeps the lines that fit, and the outline button moves under "..." when
// solid + outline + "..." do not fit one line. Every card is the one main height from a css variable (B2); a card
// in the horn is placed from that height, and a Runner Motif part keeps its board's geometry. Phone only: nothing here
// runs on the desktop.
// The methods are mixed into the Home view with the other home-* classes. Tested in Node:
// tapestry/test/home/home-phone-card.test.js.
import type { HomePhonePartState } from './home-view-state';
const { getAct } = require('./home-acts.ts');
const { hideNextEventRows } = require('./home-next-event-rows.ts');
const { PHONE_PIN } = require('./home-hero-state.ts');
const { markPhonePicture, markSlotPicture } = require('./home-seat-marks.ts');
const {
  getIsMainCard,
  getIsPictureDrawn,
  getVisibleH,
  getMainCardH,
  getMediaCardH,
  setKnownMainH
} = require('./home-phone-main-card-rules.ts');
const {
  getCardSizeVars,
  getCardHeightKind,
  isEmptyCard,
  getTitleSize,
  getBodyLines,
  getMuteLine,
  splitButtons
} = require('./home-phone-card-rules.ts');

const ROW_GAP = 8;
const MORE_WIDTH = 44;
const TITLE_LINE = 28.8; // (24 px at 1.2)
const MUTE_GAP = 6;
const SMALL_TITLE = 15;
const NO_LIMIT = 9999;
const QUIET_STYLES = ['wh-btn-quiet', 'wh-btn-plain'];
const CARD = ':scope > .wh-l2-card:not(.wh-pic), :scope > .wh-ph-media';

type Entry = { label: string; act: { do: string; args?: unknown }; isArtOnly?: boolean };
type RowState = { row: any; alt: any; more: any; rest: Entry[]; args: { host: any; entries: Entry[]; button: any } };

/** The row of each card: its alt button, its "..." button and the entries that always sit under "...". */
const rows = new WeakMap<object, RowState>();

const getOwn = (parent: any, selector: string): any => parent.querySelector(':scope > ' + selector);
// The room the "..." takes in the button row: none once it has moved up into the post's header.
const getMoreRoom = (more: any, row: any): number => (more.parentElement === row ? more.offsetWidth || MORE_WIDTH : 0);
const isQuietButton = (button: any): boolean => QUIET_STYLES.some((name) => button.classList.contains(name));
const toEntry = (button: any): Entry | null => {
  const act = getAct(button, 'click');
  return act ? { label: button.textContent || '', act } : null;
};

/** A button takes the look of its place in the row: the solid one, the outline one (the css has both already). */
function setButtonLook(button: any, style: 'solid' | 'line') {
  for (const name of Array.from<string>(button.classList)) if (/^wh-btn-/.test(name)) button.classList.remove(name);
  button.classList.add('wh-btn-' + style);
}

/** The child of `article` holding `node` (the node itself if it is one; the Word card's meaning sits in a row). */
function getChildOf(article: any, node: any): any {
  let child = node;
  while (child && child.parentElement && child.parentElement !== article) child = child.parentElement;
  return child && child.parentElement === article ? child : null;
}

type WordSlots = { title: any; body: any; details: any[] };

/** The words of a card by slot: the title (heading, or quote), the body (first text block), the details to fold. */
function findWordSlots(article: any): WordSlots {
  const heading = getOwn(article, '.wh-card-title'),
    quote = getOwn(article, '.wh-card-quote'),
    mean = article.querySelector('.wh-word-mean'),
    blocks = [heading ? quote : null, getOwn(article, '.wh-card-text'), getOwn(article, '.wh-card-list'), mean],
    body = blocks.find((block) => !!block) || getOwn(article, '.wh-card-sub');
  return { title: heading || (mean ? null : quote), body, details: findDetails(article, body) };
}

/** The source line, the detail line and a quote's author: what folds into the one mute line. */
function findDetails(article: any, body: any): any[] {
  const from = article.querySelector(':scope > .wh-card-head .wh-card-from') || getOwn(article, '.wh-card-from'),
    sub = getOwn(article, '.wh-card-sub'),
    byline = getOwn(article, '.wh-quote-by');
  return [from, sub === body ? null : sub, byline].filter((each) => !!each);
}

/** Every button of a card's row, its quiet row (the circle card's) included, in order. */
function getRowButtons(article: any): any[] {
  const getButtonsIn = (selector: string) => Array.from<any>(article.querySelectorAll(selector + ' button.wh-btn'));
  return [...getButtonsIn(':scope > .wh-actions'), ...getButtonsIn(':scope > .wh-quiet-row')];
}

/** What the slot and the card hold, once the card is built: css reads these marks in place of :has. The slot holds a
 *  post, an inset picture and the text box card; the card holds a title (or a word row) and words (a body counts too);
 *  a row no kind. */
function markPhoneCardHolds(part: any, article: any) {
  part.classList.toggle('wh-ph-posted', !!part.querySelector('.wh-ph-post'));
  part.classList.toggle('wh-ph-has-inset', !!part.querySelector('.wh-ph-inset'));
  part.classList.toggle('wh-ph-has-textbox', !!getOwn(part, '.wh-ph-textbox'));
  markPhonePicture(part);
  const hasTitle = !!article.querySelector(':scope > .wh-ph-title, :scope > .wh-word-row');
  article.classList.toggle('wh-ph-has-title', hasTitle);
  article.classList.toggle('wh-ph-has-words', hasTitle || !!getOwn(article, '.wh-ph-body'));
  for (const row of Array.from<any>(article.querySelectorAll('.wh-ph-row')))
    row.classList.toggle('wh-ph-row-plain', !row.querySelector('.wh-ph-row-kind'));
}

/** Where the words must end: the card's own foot (the card has one exact height, so words that need more than it leaves
 *  are cut to the lines that fit, never left pushing the buttons out). */
function getFootFloor(article: any): number {
  const foot = getOwn(article, '.wh-ph-foot'),
    pad = typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(article).paddingBottom) || 0 : 0,
    limit = article.clientHeight - pad;
  return foot ? Math.min(foot.offsetTop, limit - foot.offsetHeight) : limit;
}

/** A drawn width that is no width: the tides take it for a width that changed. */
const NOT_DRAWN_W = -1;

interface HomePhoneCard extends HomePhonePartState {}
class HomePhoneCard {
  // Every slot reshaped (the phone's drawing calls this before it places the pairs).
  shapePhoneCards(parts: any[]) {
    const style = this.feedEl && this.feedEl.style;
    if (style) for (const [name, value] of Object.entries(getCardSizeVars())) style.setProperty(name, String(value));
    this.setPhoneCardMainVars();
    for (const item of parts) {
      this.phoneTilePicture?.(item); // (a wordless Motif part wears an Art-pool picture: home-phone-tile.ts)
      this.shapePhoneCard(item);
    }
    if (typeof document !== 'undefined' && document.fonts && !this.phoneCardFonts) {
      this.phoneCardFonts = true; // (the words are measured again once the fonts are in)
      document.fonts.ready.then(() => this.fitPhoneCardsAgain());
    }
  }

  // Every slot fitted to its box (after the pairs are placed).
  fitPhoneCards(parts: any[]) {
    for (const item of parts) this.fitPhoneCard(item);
    for (const item of parts) this.settlePhoneFoot?.(item); // (every "..." on one line: home-look-clear.ts)
    this.fitNextEventRows?.(parts); // (the Next event card's rows that fit: home-next-event-rows.ts)
    this.keepGlyphsClear?.(parts); // (each glyph 20 px clear of the placed words: home-glyph-clear.ts)
  }

  // The slots drawn after the page was placed (a tide row filling): drawn, shaped and fitted at once.
  placeNewPhoneCard(item: any) {
    if (!item.entry.row.motif) this.drawLookLines(item.el, item.part, this.getPhoneSize(item.el));
    this.phoneTilePicture?.(item);
    this.shapePhoneCard(item);
    this.fitPhoneCard(item);
    this.settlePhoneFoot?.(item);
    this.tidyPhoneRowLabels?.();
    this.keepGlyphsClear?.([item]);
  }

  // The words fonts loaded: every card is measured again.
  fitPhoneCardsAgain() {
    for (const item of this.lookParts || []) {
      const article = item.el.querySelector(CARD);
      if (article) delete article.dataset.phKey;
    }
    this.fitPhoneCards(this.lookParts || []);
    this.replacePhonePairs?.(); // (the fonts changed the words: an interlock piece may need to be taller)
  }

  // One slot: its height, then (once) its slots and its button row.
  shapePhoneCard(item: any) {
    const part = item.el,
      article = part.querySelector(CARD);
    markSlotPicture(part); // (a tile's picture is drawn just before: css reads the mark, not :has)
    if (!article) return;
    const isMedia = article.classList.contains('wh-ph-media'),
      isShot = article.classList.contains('wh-ph-shot'),
      isFree = !!part.parentElement?.closest?.('.wh-ph-pair');
    if (!article.dataset.phCard) {
      this.buildPhoneCard(item, article, { isMedia, isShot, isFree });
      markPhoneCardHolds(part, article);
      // ("..." goes up into the header, home-phone-post.ts; a review card keeps its foot row, as the mock has it)
      if (!article.classList.contains('is-review')) this.phonePostMoveMore?.(article);
    }
    if (!isFree && !isShot) this.setPhoneCardHeight(part, article, isMedia);
    if (isFree && !isShot) this.markPairMedia(part, isMedia);
  }

  // A media card in a pair host (a Runner Motif part or a horn pair piece) is not a free card, so the main media card's
  // layout is set here (its part's height stays the Motif board's or the pair's own).
  markPairMedia(part: any, isMedia: boolean) {
    part.classList.toggle('wh-ph-main-media', isMedia);
  }

  // The slots, once: a media card's, a list card's (home-phone-rows.ts), an empty-state card's (words only, no row),
  // or the usual ones with the button row.
  buildPhoneCard(item: any, article: any, kind: { isMedia: boolean; isShot: boolean; isFree: boolean }) {
    const marks = article.dataset;
    marks.phCard = '1';
    this.phonePostBuild?.(item, article, kind); // (the header row and the inset picture: home-phone-post.ts)
    if (kind.isMedia) return this.markPhoneCardMedia(article);
    if (kind.isShot) return this.markPhoneCardWords(article);
    const list = this.phoneRowsDraw?.(item, article) || '';
    if (list) marks.phList = list;
    else {
      const hasTitle = !!(
        getOwn(article, '.wh-card-title') ||
        getOwn(article, '.wh-card-quote') ||
        getOwn(article, '.wh-word-row')
      );
      const isEmpty = isEmptyCard({ hasTitle, hasButtons: getRowButtons(article).length > 0, hasRows: false });
      if (isEmpty && !kind.isFree) marks.phEmpty = '1';
      this.markPhoneCardWords(article);
    }
    this.buildPhoneCardRow(article);
  }

  // Standard, or tall for a card on its picture and a media card (a hook for the picture's layout): every card is the
  // one main height (B2, home-phone-main-card-rules.ts), a list card and an empty-state card included.
  setPhoneCardHeight(part: any, article: any, isMedia: boolean) {
    // (a photo post whose picture failed stays tall: its frame shows the tile, never a blank box)
    const isArted =
        part.classList.contains('wh-l2-arted') &&
        (!part.classList.contains('wh-l2-noart') || article.dataset.phPhoto === '1'),
      base = getCardHeightKind({ isArted, isMedia }),
      kind = article.dataset.phList === 'tall' ? 'tall' : base;
    part.classList.toggle('wh-ph-tall', kind === 'tall');
    part.classList.toggle('wh-ph-std', kind === 'standard');
    // (every card is the main height, exactly; a Runner Motif part keeps its board's geometry and the text box card is
    // as tall as its words: home-phone-main-card-rules.ts)
    const isMotifPart = !!part.parentElement?.classList?.contains('wh-ph-motif'),
      isMain = getIsMainCard({ isMotifPart, isTextBox: article.classList.contains('wh-ph-textbox') });
    part.classList.toggle('wh-ph-main', isMain);
    // (a media card in a Runner Motif part has the main media card's layout, at the main height)
    part.classList.toggle('wh-ph-main-media', (isMain || isMotifPart) && isMedia);
  }

  // The main card's heights from the scroller as it is now: one pair of variables on the feed, set on opening and when
  // the page is placed again (a resize or a turn). The search bar is fixed over the scroller's top.
  setPhoneCardMainVars() {
    const style = this.feedEl && this.feedEl.style,
      scroller = this.contentEl;
    if (!style || !scroller) return;
    const visibleH = getVisibleH(scroller.clientHeight, PHONE_PIN.resultsTop);
    const mainH = getMainCardH(visibleH);
    style.setProperty('--wh-ph-main-h', mainH + 'px');
    style.setProperty('--wh-ph-media-h', getMediaCardH(visibleH) + 'px');
    style.setProperty('--wh-ph-card-w', Math.round(this.tidePhoneWidth(scroller.clientWidth) || 0) + 'px');
    // (the Runner's phone Motifs are laid out at this height: when it is not the one they were laid out at, the next
    // placing lays them out again, as a new width does: home-tides.ts tidePlace)
    if (setKnownMainH(mainH) && this.tideDrawnW !== undefined) this.tideDrawnW = NOT_DRAWN_W;
  }

  // The pill stays; the title is the heading (or the quote when the card has no heading); the body is the first text
  // block; the source and the detail fold into one mute line under the body.
  markPhoneCardWords(article: any) {
    const { title, body, details } = findWordSlots(article);
    title?.classList.add('wh-ph-title');
    body?.classList.add('wh-ph-body');
    const line = getMuteLine(...details.map((each) => each.textContent));
    for (const each of details) each.remove();
    if (!line) return;
    const mute = article.createDiv({ cls: 'wh-ph-mute', text: line }),
      after = getChildOf(article, body || title || getOwn(article, '.wh-card-head'));
    article.insertBefore(mute, after ? after.nextSibling : null);
  }

  // A media card: its title is the title, its notes the body, its date the mute line; its "..." is the shared list.
  markPhoneCardMedia(article: any) {
    const body = getOwn(article, '.wh-ph-media-body');
    if (!body) return;
    getOwn(body, '.wh-card-title')?.classList.add('wh-ph-title');
    getOwn(body, '.wh-ph-notes')?.classList.add('wh-ph-body');
    getOwn(body, '.wh-card-from')?.classList.add('wh-ph-mute');
    const acts = getOwn(body, '.wh-actions');
    if (!acts) return;
    acts.classList.add('wh-ph-foot');
    acts.firstElementChild?.classList.add('wh-ph-main');
    acts.lastElementChild?.classList.add('wh-ph-more');
  }

  // The button row: the solid and the outline button stay; everything else becomes an entry of the "..." list.
  buildPhoneCardRow(article: any) {
    const row = getOwn(article, '.wh-actions'),
      buttons = getRowButtons(article);
    if (!row || !buttons.length) return;
    const split = splitButtons({
      buttons: buttons.map((button) => ({ width: 0, isQuiet: isQuietButton(button) })),
      moreW: MORE_WIDTH,
      innerW: NO_LIMIT,
      gap: ROW_GAP
    });
    const main = buttons[split.main],
      alt = split.alt >= 0 ? buttons[split.alt] : null,
      rest = split.menu.map((index) => toEntry(buttons[index])).filter((entry) => !!entry) as Entry[];
    for (const button of buttons) if (button !== main && button !== alt) button.remove();
    for (const empty of Array.from<any>(article.querySelectorAll('.wh-quiet-pair, .wh-quiet-row'))) empty.remove();
    row.classList.add('wh-ph-foot');
    setButtonLook(main, 'solid');
    main.classList.add('wh-ph-main');
    if (alt) setButtonLook(alt, 'line');
    alt?.classList.add('wh-ph-alt');
    row.append(main, ...(alt ? [alt] : []));
    const args = { host: article, entries: [] as Entry[], button: null as any },
      more = this.makeHomeButton(row, { label: '…', style: 'line' }, { do: 'actPhoneMenuToggle', args });
    more.classList.add('wh-ph-more');
    more.setAttr('aria-label', 'More');
    more.setAttr('aria-haspopup', 'true');
    args.button = more;
    rows.set(article, { row, alt, more, rest, args });
  }

  // One slot fitted: the outline button in the row or under "...", the title's size, the body's lines.
  fitPhoneCard(item: any) {
    const part = item.el,
      article = part.querySelector(CARD);
    if (!article || !part.offsetWidth) return;
    const key = String(part.offsetWidth);
    if (article.dataset.phKey === key) return;
    article.dataset.phKey = key;
    this.fitPhoneRow(article);
    hideNextEventRows(article); // (the words are fitted as before; the Next event card's rows take what is left)
    this.fitPhoneWords(article, {
      isMedia: article.classList.contains('wh-ph-media'),
      isFixed: !!part.parentElement?.closest?.('.wh-ph-pair')
    });
    this.fitPhonePicture(part, article);
  }

  // A liked video's picture box takes the room the words and the button row leave (cropped); under the floor it is not
  // drawn and the card is its words on its tone (the class is off while it measures).
  fitPhonePicture(part: any, article: any) {
    if (!part.classList.contains('wh-ph-main-media')) return;
    part.classList.remove('wh-ph-nopic');
    const frame = getOwn(article, '.wh-ph-inset');
    if (frame) part.classList.toggle('wh-ph-nopic', !getIsPictureDrawn(frame.offsetHeight));
  }

  // The outline button stays in the row only when solid + outline + "..." fit its width on one line.
  fitPhoneRow(article: any) {
    const state = rows.get(article);
    if (!state) return;
    const { row, alt, more, rest, args } = state,
      main = row.querySelector('.wh-ph-main');
    if (alt) alt.style.display = '';
    more.style.display = '';
    const buttons = [{ width: main.offsetWidth, isQuiet: false }];
    if (alt) buttons.push({ width: alt.offsetWidth, isQuiet: false });
    const split = splitButtons({
        buttons,
        moreW: getMoreRoom(more, row),
        innerW: row.clientWidth,
        gap: ROW_GAP
      }),
      isAltOut = !!alt && split.alt < 0,
      altEntry = alt ? toEntry(alt) : null,
      entries = this.getPhoneCardEntries(article, isAltOut && altEntry ? [altEntry, ...rest] : rest);
    if (alt) alt.style.display = isAltOut ? 'none' : '';
    args.entries.splice(0, args.entries.length, ...entries);
    more.style.display = entries.length ? '' : 'none';
  }

  // The picture editor's corner dots are not drawn on a phone post: the same act is an entry of the ... list instead,
  // for a card that has art (home-phone-menu.ts lists it only then).
  getPhoneCardEntries(article: any, entries: Entry[]): Entry[] {
    const button = article.closest?.('.wh-l2-part')?.querySelector(':scope > .wh-l2-artbtn'),
      act = button ? getAct(button, 'click') : null;
    return act ? [...entries, { label: 'Picture and glyph', act, isArtOnly: true }] : entries;
  }

  // The title: 24 px up to two lines, else 20 px; the body: the lines that fit between the title and the button row.
  fitPhoneWords(article: any, { isMedia, isFixed }: { isMedia: boolean; isFixed: boolean }) {
    const scope = isMedia ? getOwn(article, '.wh-ph-media-body') : article,
      title = scope && getOwn(scope, '.wh-ph-title');
    if (title) {
      title.classList.remove('wh-ph-t15');
      const fit = getTitleSize(Math.round(title.offsetHeight / TITLE_LINE));
      title.classList.toggle('wh-ph-t15', fit.size === SMALL_TITLE);
    }
    const body = scope && scope.querySelector('.wh-ph-body');
    if (!body || isMedia || isFixed) return; // (a pair piece and a tall card keep their own room: three lines)
    body.style.display = '';
    body.style.removeProperty('--wh-ph-lines');
    const mute = getOwn(article, '.wh-ph-mute'),
      free = getFootFloor(article) - body.offsetTop - (mute ? mute.offsetHeight + MUTE_GAP : 0),
      lines = getBodyLines(free);
    body.style.setProperty('--wh-ph-lines', String(lines));
    body.style.display = lines ? '' : 'none';
  }
}

// The names the other Home files still call this mixin by; they point at the verb-first methods above.
const OLD_NAMES: Record<string, string> = {
  phoneCardsShape: 'shapePhoneCards',
  phoneCardsFit: 'fitPhoneCards',
  phonePlaceNew: 'placeNewPhoneCard',
  phoneCardsRefit: 'fitPhoneCardsAgain',
  phoneCardShape: 'shapePhoneCard',
  phoneCardFit: 'fitPhoneCard',
  phoneCardMainVars: 'setPhoneCardMainVars'
};
for (const [oldName, newName] of Object.entries(OLD_NAMES)) {
  Object.defineProperty(HomePhoneCard.prototype, oldName, {
    value: function callByNewName(this: any, ...args: unknown[]) {
      return this[newName](...args);
    },
    writable: true,
    configurable: true
  });
}

if (typeof module !== 'undefined') module.exports = { HomePhoneCard };
