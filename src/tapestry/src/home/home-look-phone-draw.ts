// caps: none
// Tapestry (view): Work Home, Look 2 on a phone: draws the phone plan (home-look-phone.ts) and places the horn. The
// methods are mixed into the Home view with the other home-* classes; home-look-rows.ts hands the feed here when
// the phone layout is on (a phone, or a Home pane under 900 px). Plain cards are one column in the flow (css:
// .tp-ph-on); the horn is a box of fixed height with its pieces placed in it and clipped to the paths of
// art/look-shapes.ts. No pokeball (the user, 2026-11-07). Tested in Node:
// tapestry/test/home/home-look-phone-draw.test.js. Looks checked in the phone harness and in Obsidian.
import type { HomePhonePartState } from './home-view-state';
const { getLookPhone } = require('./home-look-phone.ts');
const { setInlineSide } = require('./home-look-inline-sides.ts');
const { setPartClip } = require('./home-look-part-clip.ts');
const { getPhoneHorn, PHONE_GAP } = require('../art/look-shapes.ts');
const { getSlotOrder } = require('./home-look-motion.ts');
const { getWrappedItems } = require('./home-look-wrap-circle.ts');
const { HOME_ROW_NAMES_LOOK } = require('../../../shuttle/src/home/rows.ts');

const SIDES = 2;
const PAGE_SIDES = PHONE_GAP * SIDES; // (cards are the screen width minus 28 px a side)

type Box = { x: number; y: number; w: number; h: number };
type Role = 'upper' | 'lower';
type Piece = { element: any; role: Role; part: any };
type Pair = { kind: 'horn'; element: any; pieces: Piece[]; isEmpty: boolean };
type Adder = (part: any, extra?: { host?: any; role?: Role }) => any;

interface WorkHomeLookPhone extends HomePhonePartState {}
class WorkHomeLookPhone {
  // The phone's rows: Now first, then each row behind its label. `rows` are the board's rows at the board's width.
  drawPhoneRows(feed, rows) {
    this.phonePairs = [] as Pair[];
    let section: any = null,
      stage: any = null,
      key = '',
      index = 0;
    const open = (rowKey: string) => {
      key = rowKey;
      index = 0;
      section = feed.createEl('section', { cls: 'wh-l2-row wh-ph-lane', attr: { 'data-row': rowKey } });
      stage = null;
    };
    const makeStage = () => (stage = section.createDiv({ cls: 'wh-l2-stage wh-ph-stage' }));
    const add: Adder = (part, extra = {}) => {
      const element = this.drawLookPart(extra.host ?? stage, part);
      element.addClass('wh-ph-part');
      if (extra.role) element.addClass('wh-ph-' + extra.role);
      element.style.setProperty('--i', String(getSlotOrder(index++)));
      this.lookParts.push({ row: key, section, stage, part, el: element });
      return element;
    };
    // (under a picked topic today's rows are not drawn at all: home-tag-filter-view.ts)
    // (a card with a button is never hidden; one with none is, even the AI-Off "Needs a #tag tag" card: phone law)
    const hasAction = (label: string) => !!(this.hasEmptyButton ?? this.hasEmptyAction)?.call(this, label);
    for (const entry of getLookPhone(
      this.tagTodayRows ? this.tagTodayRows(rows) : rows,
      hasAction,
      (this as unknown as { lookData?: { quiet?: string[] } }).lookData?.quiet ?? [] // (the build's held seats)
    )) {
      if (entry.kind === 'now' || entry.kind === 'life') {
        open(entry.kind);
        makeStage();
        add(entry.part);
      } else if (entry.kind === 'label') {
        open(entry.key);
        this.drawPhoneHead(section, entry);
        makeStage();
      } else if (entry.kind === 'card') add(entry.part);
      else this.drawPhonePair(entry, add, stage);
    }
    this.tagFeedFinish?.(feed); // (a topic's empty line, a screen-tall page: home-tag-filter-view.ts)
  }

  // The label of a row: Cinzel in ochre with the divider line beside it, and its subtext (no "See all": a list shows
  // what fits and the extras are not shown, law 4).
  drawPhoneHead(section, entry) {
    const names = HOME_ROW_NAMES_LOOK[entry.key];
    if (!names) return;
    const head = section.createDiv({ cls: 'wh-l2-head wh-ph-head' });
    head.createDiv({ cls: 'wh-l2-rl', text: names[0] });
    head.createDiv({ cls: 'wh-l2-rule' }); // (the divider line of the desktop row headers, beside the label)
    if (names[1]) head.createDiv({ cls: 'wh-l2-rsub', text: names[1] });
  }

  // The horn: a box whose pieces are placed (and clipped) by placePhone.
  drawPhonePair(entry, add: Adder, stage) {
    const box = stage.createDiv({ cls: 'wh-ph-pair wh-ph-' + entry.kind });
    const roles: [Role, any][] = [
      ['upper', entry.upper],
      ['lower', entry.lower]
    ];
    const pieces: Piece[] = roles.map(([role, part]) => ({ role, part, element: add(part, { host: box, role }) }));
    this.phonePairs.push({ kind: entry.kind, element: box, pieces, isEmpty: !!entry.isEmpty } as Pair);
  }

  // Place every pair at the width the column has now (the side margins are css: the pair is as wide as a plain card).
  placePhone() {
    if (!this.lookParts) return;
    this.feedEl.classList.add('wh-ph-feed');
    this.fitPhoneSide();
    this.phoneCardsShape?.(this.lookParts); // (the card template: slots, button row, height: home-phone-card.ts)
    for (const pair of (this.phonePairs || []) as Pair[]) {
      const width = pair.element.clientWidth || Math.max(0, this.getFeedWidth() - PAGE_SIDES);
      this.placePhoneHorn(pair, width);
    }
    // (every size is read before any lines are drawn: a read after a drawing lays the page out again, once a card)
    const sizes = this.lookParts.map((item) => this.getPhoneSize(item.el));
    // (a card that wraps a circle holding a glyph draws none of its own: the circles are drawn first)
    const wrapped = this.lookParts.map((item) => getWrappedItems(this.lookParts, item));
    const order = sizes
      .map((_size, index) => index)
      .sort((first, second) => wrapped[first].length - wrapped[second].length);
    for (const index of order) this.drawPhoneLines(this.lookParts[index], sizes[index]);
    this.phoneCardsFit?.(this.lookParts); // (title size, body lines and the outline button, at the placed size)
    this.replacePhonePairs(); // (the words are fitted now: an interlock piece too short for them is laid taller)
    this.tidyPhoneRowLabels?.(); // (a row label that only repeats its card is hidden: home-phone-row-label.ts)
    this.placeCardArtButtons?.([], true); // (which slots have a ⚙: home-card-art.ts)
  }

  // One slot's lines: the part drawn with no glyph of its own when it wraps a circle that holds one.
  drawPhoneLines(item, size) {
    const hasCircleGlyph = getWrappedItems(this.lookParts, item).some((circle) =>
      circle.el.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)')
    );
    this.drawLookLines(item.el, hasCircleGlyph ? { ...item.part, hasCircleGlyph } : item.part, size);
  }

  // One card drawn again in its slot (a new label, a changed note): the steps of placePhone for that card only, and its
  // horn when it is a piece of one. The other cards keep their places: placing the whole page costs 100-300 ms.
  placePhoneOne(item) {
    this.phoneTilePicture?.(item);
    this.phoneCardShape(item);
    this.drawPhoneLines(item, this.getPhoneSize(item.el));
    this.phoneCardFit(item);
    this.settlePhoneFoot?.(item);
    this.keepGlyphsClear?.([item]);
    const pair = ((this.phonePairs || []) as Pair[]).find((each) =>
      each.pieces.some((piece) => piece.element === item.el)
    );
    if (pair) this.placePhoneHorn(pair, pair.element.clientWidth || Math.max(0, this.getFeedWidth() - PAGE_SIDES));
    this.tidyPhoneRowLabels?.();
    this.placeCardArtButtons?.([], true);
  }

  // Every pair measured and placed again at the width it has now (the words changed size after the first placing: a
  // title that went to 20 px or a font that arrived), so a piece never holds more than its box and its button row keeps
  // the card's bottom padding.
  replacePhonePairs() {
    for (const pair of (this.phonePairs || []) as Pair[]) {
      const width = pair.element.clientWidth || Math.max(0, this.getFeedWidth() - PAGE_SIDES);
      this.placePhoneHorn(pair, width);
    }
  }

  // Cards are the screen width minus 28 px a side: the page has its own gutter (the hero's), the feed adds the rest.
  fitPhoneSide() {
    const feed = this.feedEl;
    feed.style.removeProperty('--wh-ph-side');
    if (!this.root || !feed.getBoundingClientRect) return;
    const gutter = feed.getBoundingClientRect().left - this.root.getBoundingClientRect().left;
    feed.style.setProperty('--wh-ph-side', Math.max(0, PHONE_GAP - gutter) + 'px');
  }

  getPhoneSize(element) {
    return { w: element.clientWidth || 0, h: element.offsetHeight || 0 };
  }

  // The height a lower card's words need at its width (its own box is set first): the pair grows when that is more than
  // the mock's. 0 when nothing can be measured (tests).
  getPhoneNeed(pair: Pair, box: { rect: Box } | null, role: Role = 'lower'): number {
    const lower = pair.pieces.find((piece) => piece.role === role);
    if (!lower || !box) return 0;
    const element = lower.element,
      card = element.firstElementChild;
    this.setBox(element, box.rect);
    if (!card || !card.style) return 0;
    const kept = [element.style.height, card.style.height];
    element.style.height = 'auto';
    card.style.height = 'auto';
    const need = Math.ceil(element.offsetHeight || 0);
    [element.style.height, card.style.height] = kept;
    return need;
  }

  placePhoneHorn(pair: Pair, width: number) {
    let shape = getPhoneHorn(width, { isEmpty: pair.isEmpty });
    const need = this.getPhoneNeed(pair, shape.lower),
      upperNeed = this.getPhoneNeed(pair, shape.upper, 'upper');
    if (need > shape.lower.rect.h || upperNeed > shape.upper.rect.h)
      shape = getPhoneHorn(width, { isEmpty: pair.isEmpty, lowerH: need, upperH: upperNeed });
    const style = pair.element.style;
    style.height = shape.h + 'px';
    for (const piece of pair.pieces) this.setPiece(piece.element, piece.role === 'upper' ? shape.upper : shape.lower);
  }

  // One piece of a pair: its box in the pair, cut to its path (the path is in the piece's own pixels).
  setPiece(element, piece: { rect: Box; path: string } | null) {
    if (!piece) return;
    const style = this.setBox(element, piece.rect);
    style.borderRadius = '';
    setInlineSide(element, 'border-radius', '0');
    setPartClip(element, `path("${piece.path}")`);
  }

  setBox(element, rect: Box) {
    const style = element.style;
    style.left = rect.x + 'px';
    style.top = rect.y + 'px';
    style.width = rect.w + 'px';
    style.height = rect.h + 'px';
    return style;
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeLookPhone };
